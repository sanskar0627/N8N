import { asRecord } from "@/features/executions/lib/record";

const text = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

const listOf = (value: unknown) => (Array.isArray(value) ? value : []);

const readChoice = (value: unknown) => {
  const choice = asRecord(value);
  return text(choice.label) || text(choice.other);
};

const readChoices = (value: unknown) => {
  if (Array.isArray(value)) return value.map(readChoice).filter(Boolean);
  const { labels, other } = asRecord(value);
  return [...listOf(labels).map(text), text(other)].filter(Boolean);
};

const readAnswer = (answer: Record<string, unknown>) => {
  const type = text(answer.type);
  const value = answer[type];
  switch (type) {
    case "choice":
      return readChoice(value);
    case "choices":
      return readChoices(value).join(", ");
    case "boolean":
      return value === true ? "Yes" : "No";
    case "number":
      return typeof value === "number" ? value : text(value);
    case "file_urls":
      return listOf(value).map(text).filter(Boolean).join(", ");
    case "signature":
      return text(asRecord(value).url);
    case "payment": {
      const payment = asRecord(value);
      return payment.success === false ? "Not paid" : text(payment.amount);
    }
    case "multi_format": {
      const { text: written, transcript } = asRecord(value);
      return text(written) || text(transcript);
    }
    default:
      return text(value);
  }
};

const cleanTitle = (title: string) =>
  title
    .replace(/\{\{[^{}]*\}\}/g, "...")
    .replace(/\s+/g, " ")
    .trim();

const collectFields = (fields: unknown): Record<string, unknown>[] =>
  listOf(fields)
    .map(asRecord)
    .flatMap((field) => [
      field,
      ...collectFields(asRecord(field.properties).fields),
    ]);

const UNSAFE_NAMES = ["__proto__", "constructor", "prototype"];

const readAnswers = (response: Record<string, unknown>) => {
  const fields = collectFields(asRecord(response.definition).fields);
  const titles = new Map(
    fields.map((field) => [text(field.id), cleanTitle(text(field.title))]),
  );

  const answers: Record<string, string | number> = {};
  for (const [index, entry] of listOf(response.answers).entries()) {
    const answer = asRecord(entry);
    const field = asRecord(answer.field);
    const title =
      titles.get(text(field.id)) || text(field.ref) || `Question ${index + 1}`;
    const base = UNSAFE_NAMES.includes(title) ? `Question ${index + 1}` : title;
    let name = base;
    for (let count = 2; Object.hasOwn(answers, name); count++) {
      name = `${base} (${count})`;
    }
    answers[name] = readAnswer(answer);
  }
  return answers;
};

export const buildTypeformData = (payload: Record<string, unknown>) => {
  const response = asRecord(payload.form_response);
  const answers = listOf(response.answers).map(asRecord);
  const { score } = asRecord(response.calculated);
  return {
    typeform: {
      formTitle: cleanTitle(text(asRecord(response.definition).title)),
      email: text(answers.find(({ type }) => type === "email")?.email),
      submittedAt: text(response.submitted_at),
      score: typeof score === "number" ? score : null,
      answers: readAnswers(response),
      hidden: asRecord(response.hidden),
      raw: payload,
    },
  };
};
