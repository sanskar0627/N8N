export const TEMPLATE_GROUP_IDS = [
  "manual",
  "schedule",
  "forms",
  "payments",
  "apps",
] as const;

export type TemplateGroupId = (typeof TEMPLATE_GROUP_IDS)[number];

export const TEMPLATE_GROUPS: ReadonlyArray<{
  id: TemplateGroupId;
  title: string;
  label: string;
}> = [
  { id: "manual", title: "Run it yourself", label: "Run it yourself" },
  { id: "schedule", title: "On a schedule", label: "On a schedule" },
  { id: "forms", title: "When someone fills in a form", label: "Forms" },
  { id: "payments", title: "When a payment happens", label: "Payments" },
  {
    id: "apps",
    title: "When something happens elsewhere",
    label: "Other events",
  },
];

export type TemplateSummary = {
  id: string;
  name: string;
  benefit: string;
  group: TemplateGroupId;
  icons: Array<{ id: string; icon: string; label: string }>;
  needs: string[];
};

const READY_WORDS = "works right away without a key";

const hasWord = (text: string, word: string) =>
  word.length > 2
    ? text.includes(word)
    : text.split(/[^\p{L}\p{N}]+/u).some((part) => part.startsWith(word));

export const findTemplates = <T extends TemplateSummary>(
  templates: readonly T[],
  { search, group }: { search: string; group: TemplateGroupId | null },
) => {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return templates.filter((template) => {
    if (group && template.group !== group) return false;
    const text = [
      template.name,
      template.benefit,
      ...template.icons.map(({ label }) => label),
      ...(template.needs.length > 0 ? template.needs : [READY_WORDS]),
    ]
      .join(" ")
      .toLowerCase();
    return words.every((word) => hasWord(text, word));
  });
};
