import type { BetterAuthOptions, DBAdapter } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import type { Session, User } from "@/generated/prisma/client";
import prisma from "@/lib/db";

type FindOne = DBAdapter<BetterAuthOptions>["findOne"];

const readSessionToken = ({
  model,
  where,
  select,
  join,
}: Parameters<FindOne>[0]) => {
  const [condition] = where;
  const isSessionLookup =
    model === "session" &&
    !select &&
    where.length === 1 &&
    condition.field === "token" &&
    (condition.operator ?? "eq") === "eq" &&
    Object.keys(join ?? {}).join() === "user";
  return isSessionLookup && typeof condition.value === "string"
    ? condition.value
    : null;
};

type SessionRow = Session &
  Pick<User, "name" | "email" | "emailVerified" | "image"> & {
    userCreatedAt: Date;
    userUpdatedAt: Date;
  };

const findSessionWithUser = async (token: string) => {
  const [row] = await prisma.$queryRaw<SessionRow[]>`
    SELECT session.*, account."name", account."email", account."emailVerified", account."image",
      account."createdAt" AS "userCreatedAt", account."updatedAt" AS "userUpdatedAt"
    FROM "session"
    JOIN "user" account ON account."id" = session."userId"
    WHERE session."token" = ${token}
  `;
  if (!row) return null;

  const {
    name,
    email,
    emailVerified,
    image,
    userCreatedAt,
    userUpdatedAt,
    ...session
  } = row;
  return {
    ...session,
    user: {
      id: session.userId,
      name,
      email,
      emailVerified,
      image,
      createdAt: userCreatedAt,
      updatedAt: userUpdatedAt,
    },
  };
};

export const authDatabase = (options: BetterAuthOptions) => {
  const adapter = prismaAdapter(prisma, { provider: "postgresql" })(options);
  const findOne: FindOne = async <T>(query: Parameters<FindOne>[0]) => {
    const token = readSessionToken(query);
    return token === null
      ? adapter.findOne<T>(query)
      : ((await findSessionWithUser(token)) as T | null);
  };
  return { ...adapter, findOne };
};
