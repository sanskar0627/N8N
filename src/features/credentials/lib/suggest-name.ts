export const suggestCredentialName = (
  label: string,
  takenNames: readonly string[],
) => {
  let name = label;
  for (let count = 2; takenNames.includes(name); count++) {
    name = `${label} ${count}`;
  }
  return name;
};
