export const MAX_WORKFLOW_NAME_LENGTH = 100;

export const DEFAULT_WORKFLOW_NAME = "My workflow";

export const getNameStem = (name: string) =>
  name
    .slice(0, MAX_WORKFLOW_NAME_LENGTH - 10)
    .toWellFormed()
    .trim();

export const getFreeName = (name: string, takenNames: Iterable<string>) => {
  const taken = new Set(takenNames);
  if (!taken.has(name) && name.length <= MAX_WORKFLOW_NAME_LENGTH) return name;

  const stem = getNameStem(name);
  if (!taken.has(stem)) return stem;
  let suffix = 2;
  while (taken.has(`${stem} ${suffix}`)) suffix++;
  return `${stem} ${suffix}`;
};

export const getCopyName = (name: string) =>
  `${getNameStem(name.replace(/ copy(?: \d+)?$/, ""))} copy`;
