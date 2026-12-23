import type { TemplateSummary } from "@/features/workflows/template-groups";

const CARD_COUNT = 3;

export const pickStarters = (templates: readonly TemplateSummary[]) =>
  [...templates]
    .sort((a, b) => a.needs.length - b.needs.length)
    .slice(0, CARD_COUNT);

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
