const readOwnerEmails = () =>
  (process.env.OWNER_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

export const isOwnerAccount = (user: {
  email: string;
  emailVerified: boolean;
}) =>
  user.emailVerified === true &&
  readOwnerEmails().includes(user.email.trim().toLowerCase());
