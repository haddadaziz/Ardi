"use client";

import {
  type FormEvent,
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  type FieldErrors,
  type FormState,
  initialFormState,
} from "@/lib/form-state";

type Action = (state: FormState, form: FormData) => Promise<FormState>;
type Control = HTMLInputElement | HTMLSelectElement;

const isControl = (target: EventTarget): target is Control =>
  target instanceof HTMLInputElement || target instanceof HTMLSelectElement;

/** A form checked by the browser, then by the API, and never emptied by a refusal. */
export function useForm(action: Action) {
  const [state, submit, isPending] = useActionState(action, initialFormState);
  const { fieldErrors, check, clearCorrected, checkAll } =
    useFieldErrors(state);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.successId) ref.current?.reset();
    if (Object.keys(state.fieldErrors).length > 0)
      focusFirstInvalid(ref.current);
  }, [state]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Submitted by hand: React would otherwise empty the form after a refusal.
    event.preventDefault();
    if (isPending) return;
    if (!checkAll(event.currentTarget)) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => submit(data));
  }

  const formProps = {
    ref,
    action: submit,
    onSubmit: handleSubmit,
    onInput: (event: FormEvent) => clearCorrected(event.target),
    onBlur: (event: FormEvent) => check(event.target),
    noValidate: true,
  };
  return { state, isPending, fieldErrors, formProps };
}

/** Checked by the browser when leaving a field and on submit, then by the API. */
function useFieldErrors(state: FormState) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [checkedState, setCheckedState] = useState(state);
  if (state !== checkedState) {
    setCheckedState(state);
    setFieldErrors(state.fieldErrors);
  }

  function check(target: EventTarget) {
    // An empty field is only reported on submit: the user may just be passing by.
    if (!isControl(target) || !target.value) return;
    if (target.validity.valid) return;
    const { name } = target;
    setFieldErrors((errors) => ({ ...errors, [name]: "invalid" }));
  }

  function clearCorrected(target: EventTarget) {
    if (!isControl(target) || !target.validity.valid) return;
    const { name } = target;
    setFieldErrors((errors) => {
      const others = { ...errors };
      delete others[name];
      return others;
    });
  }

  function checkAll(form: HTMLFormElement): boolean {
    const invalid = [
      ...form.querySelectorAll<Control>(":is(input, select):invalid"),
    ];
    setFieldErrors(
      Object.fromEntries(invalid.map(({ name }) => [name, "invalid"])),
    );
    invalid[0]?.focus();
    return invalid.length === 0;
  }

  return { fieldErrors, check, clearCorrected, checkAll };
}

function focusFirstInvalid(form: HTMLFormElement | null) {
  form?.querySelector<Control>("[aria-invalid=true]")?.focus();
}
