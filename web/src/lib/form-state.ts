import type { ApiError } from "./api";

export type FieldErrors = Record<
  string,
  "invalid" | "taken" | "alreadyInvited" | "alreadyMember"
>;
/** What a form shows after a submit: the fields to correct, or a general error. */
export type FormState = {
  fieldErrors: FieldErrors;
  errorCode?: string;
  /** Changes at each success, for a form that stays on the page. */
  successId?: string;
};

export const initialFormState: FormState = { fieldErrors: {} };

const emailErrors: Record<string, FieldErrors[string]> = {
  EMAIL_TAKEN: "taken",
  ALREADY_INVITED: "alreadyInvited",
  ALREADY_MEMBER: "alreadyMember",
};

export function toFormState({ code, fields }: ApiError): FormState {
  if (emailErrors[code]) return { fieldErrors: { email: emailErrors[code] } };
  if (!fields) return { fieldErrors: {}, errorCode: code };
  return {
    fieldErrors: Object.fromEntries(
      // "crop.sowingDate" is the field "sowingDate" of the form.
      fields.map(({ field }) => [field.split(".").at(-1), "invalid"]),
    ),
  };
}
