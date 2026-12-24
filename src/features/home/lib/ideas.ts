import type { TemplateSummary } from "@/features/workflows/template-groups";

const CARD_COUNT = 3;

export const EXAMPLE_IDS = [
  "city-weather",
  "telegram-chatbot",
  "form-sorting",
  "website-down",
  "space-station",
];

export const pickIdeas = (
  templates: readonly TemplateSummary[],
  usedNames: readonly string[],
  day: number,
) => {
  const isUsed = ({ name }: TemplateSummary) =>
    usedNames.some((used) => used.startsWith(name));
  const unused = templates.filter((template) => !isUsed(template));
  const pool = unused.length >= CARD_COUNT ? unused : templates;
  return Array.from(
    { length: Math.min(CARD_COUNT, pool.length) },
    (_, index) =>
      pool[
        (day + Math.floor((index * pool.length) / CARD_COUNT)) % pool.length
      ],
  );
};
