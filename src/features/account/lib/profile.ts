export const MAX_NAME_LENGTH = 80;

type Named = { name?: string | null; email: string };

export const getChosenName = ({ name, email }: Named) => {
  const chosen = name?.trim() ?? "";
  return chosen.toLowerCase() === email.trim().toLowerCase() ? "" : chosen;
};

export const getFirstName = (user: Named) =>
  getChosenName(user).split(/\s+/)[0] ?? "";

const firstLetter = (word: string | undefined) =>
  word ? ([...word][0]?.toUpperCase() ?? "") : "";

export const getInitials = (user: Named) => {
  const words = getChosenName(user).split(/\s+/).filter(Boolean);
  return words.length > 1
    ? firstLetter(words[0]) + firstLetter(words.at(-1))
    : firstLetter(words[0] ?? user.email) || "?";
};

export const cleanName = (value: unknown) =>
  typeof value === "string"
    ? value.replace(/\p{C}/gu, "").replace(/\s+/g, " ").trim()
    : "";

export const getNameProblem = (value: unknown): string | null => {
  const name = cleanName(value);
  if (!name) return "Enter your name";
  return name.length > MAX_NAME_LENGTH
    ? `Use at most ${MAX_NAME_LENGTH} characters`
    : null;
};
