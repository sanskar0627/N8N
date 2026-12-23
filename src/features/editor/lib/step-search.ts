const scoreWord = (word: string, label: string, keywords: string[]) => {
  if (label.startsWith(word)) return 1;
  if (label.includes(word)) return 0.8;
  if (keywords.some((keyword) => keyword.startsWith(word))) return 0.6;
  return word.length > 2 && keywords.some((keyword) => keyword.includes(word))
    ? 0.4
    : 0;
};

export const scoreStep = (
  label: string,
  search: string,
  keywords: string[] = [],
) => {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const known = keywords.map((keyword) => keyword.toLowerCase());
  const scores = words.map((word) =>
    scoreWord(word, label.toLowerCase(), known),
  );
  return scores.length > 0 ? Math.min(...scores) : 1;
};
