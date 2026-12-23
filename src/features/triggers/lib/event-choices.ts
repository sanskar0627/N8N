export type EventChoice = {
  id: string;
  label: string;
  description: string;
};

export const readChoices = <T extends EventChoice>(
  choices: readonly T[],
  value: unknown,
  fallback: readonly T["id"][],
): T["id"][] => {
  const chosen = Array.isArray(value)
    ? choices.map(({ id }) => id).filter((id) => value.includes(id))
    : [];
  return chosen.length > 0 ? chosen : [...fallback];
};

export const describeChoices = (
  choices: readonly EventChoice[],
  chosen: readonly string[],
) => {
  if (chosen.length === choices.length) return "On any event";
  const labels = choices
    .filter(({ id }) => chosen.includes(id))
    .map(({ label }) => label.toLowerCase());
  return `On ${labels.join(", ")}`;
};
