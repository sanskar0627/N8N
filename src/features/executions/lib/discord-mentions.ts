type AllowedMentions = {
  parse: Array<"everyone" | "roles" | "users">;
  roles?: string[];
  users?: string[];
};

const uniqueIds = (template: string, pattern: RegExp) =>
  [...new Set([...template.matchAll(pattern)].map((match) => match[1]))].slice(
    0,
    100,
  );

export const getAllowedMentions = (template: string): AllowedMentions => {
  const parse: AllowedMentions["parse"] = [];
  if (/@(everyone|here)\b/.test(template)) {
    parse.push("everyone");
  }

  const dynamicRole = /<@&\{\{/.test(template);
  const dynamicUser = /<@!?\{\{/.test(template);
  if (dynamicRole) {
    parse.push("roles");
  }
  if (dynamicUser) {
    parse.push("users");
  }

  return {
    parse,
    ...(dynamicRole ? {} : { roles: uniqueIds(template, /<@&(\d+)>/g) }),
    ...(dynamicUser ? {} : { users: uniqueIds(template, /<@!?(\d+)>/g) }),
  };
};
