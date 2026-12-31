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

/** Refused for one field, by the rules that need the database. */
const fieldCodes: Record<string, [field: string, FieldErrors[string]]> = {
  EMAIL_TAKEN: ["email", "taken"],
  ALREADY_INVITED: ["email", "alreadyInvited"],
  ALREADY_MEMBER: ["email", "alreadyMember"],
  TAG_TAKEN: ["tagNumber", "taken"],
  ITEM_NAME_TAKEN: ["name", "taken"],
  NOT_ENOUGH_HARVEST: ["quantityKg", "invalid"],
};

export function toFormState({ code, fields }: ApiError): FormState {
  if (fieldCodes[code]) {
    const [field, error] = fieldCodes[code];
    return { fieldErrors: { [field]: error } };
  }
  if (!fields) return { fieldErrors: {}, errorCode: code };
  return {
    fieldErrors: Object.fromEntries(
      // "crop.sowingDate" is the field "sowingDate" of the form.
      fields.map(({ field }) => [field.split(".").at(-1), "invalid"]),
    ),
  };
}
