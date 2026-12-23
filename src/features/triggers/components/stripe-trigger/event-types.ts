export const parseEventTypes = (value: string) =>
  value
    .split(/[\s,]+/)
    .map((eventType) => eventType.trim())
    .filter(Boolean);

export const getEventTypesProblem = (value: string): string | null => {
  const eventTypes = parseEventTypes(value);
  if (eventTypes.length > 100) return "Use 100 event types or fewer";
  const invalid = eventTypes.find(
    (eventType) => !/^[a-z0-9_]+(\.[a-z0-9_]+)+$/.test(eventType),
  );
  return invalid
    ? `"${invalid}" doesn't look like a Stripe event. Use names such as invoice.paid`
    : null;
};
