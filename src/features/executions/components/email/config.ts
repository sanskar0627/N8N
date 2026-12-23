export const EMAIL_CONFIG = {
  defaultFrom: "onboarding@resend.dev",
  maxRecipients: 10,
  subjectMax: 250,
  contentMax: 100_000,
  outputField: "emailSubject",
  icon: "/logos/email.svg",
} as const;
