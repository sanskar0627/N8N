const LINK_ERRORS = new Map([
  ["access_denied", "You cancelled, so nothing was connected."],
  [
    "account_already_linked_to_different_user",
    "That account already belongs to another M9M user, so it can't be connected here.",
  ],
]);

export const getLinkErrorMessage = (code: string | undefined) =>
  code
    ? (LINK_ERRORS.get(code) ?? "We couldn't connect that account. Try again.")
    : null;
