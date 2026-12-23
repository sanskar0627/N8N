export const EMAIL_CONFIG = {
  defaultFrom: "onboarding@resend.dev",
  maxRecipients: 10,
  subjectMax: 250,
  contentMax: 100_000,
  outputField: "emailSubject",
  setupSteps: [
    "Create a free account at resend.com",
    "Open API Keys and create a key with sending access",
    "Copy the key and add it here",
  ],
  icon: "/logos/email.svg",
} as const;
