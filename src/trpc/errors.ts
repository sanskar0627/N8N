import { TRPCError } from "@trpc/server";
import { ZodError } from "zod";
import { EncryptionError } from "@/lib/encryption";

export const GENERIC_ERROR_MESSAGE =
  "Something went wrong on our side. Please try again.";

const prismaCode = (error: unknown) => {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return typeof code === "string" && /^P\d{4}$/.test(code) ? code : undefined;
};

export const toPublicError = (error: TRPCError): TRPCError => {
  const { cause } = error;

  if (!cause || cause instanceof TRPCError || cause instanceof ZodError) {
    return error;
  }

  if (cause instanceof EncryptionError) {
    return new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: cause.message,
    });
  }

  if (error.code !== "INTERNAL_SERVER_ERROR") {
    return error;
  }

  switch (prismaCode(cause)) {
    case "P2025":
      return new TRPCError({
        code: "NOT_FOUND",
        message: "This item no longer exists",
      });
    case "P2002":
    case "P2034":
      return new TRPCError({
        code: "CONFLICT",
        message: "This was changed somewhere else. Reload and try again.",
      });
    default:
      return error;
  }
};

export const isInternalMessage = (message: string) =>
  /prisma|__TURBOPACK__|Invalid `|constraint failed|is not a function|Cannot read propert/i.test(
    message,
  );

export const publicErrorMessage = (error: TRPCError) => {
  if (error.cause instanceof ZodError) {
    return error.cause.issues[0]?.message ?? "Invalid input";
  }

  if (error.code === "INTERNAL_SERVER_ERROR" && error.cause) {
    return GENERIC_ERROR_MESSAGE;
  }

  return error.message;
};

export const notFoundAs = async <T>(promise: Promise<T>, message: string) => {
  try {
    return await promise;
  } catch (error) {
    if (prismaCode(error) === "P2025") {
      throw new TRPCError({ code: "NOT_FOUND", message });
    }
    throw error;
  }
};
