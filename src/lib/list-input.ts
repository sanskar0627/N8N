import { z } from "zod";
import { PAGINATION } from "@/config/constants";

const MAX_PAGE = 100_000;
const MAX_SEARCH_LENGTH = 200;

const clampedInt = (min: number, max: number, fallback: number) =>
  z
    .number()
    .transform((value) => Math.min(max, Math.max(min, Math.floor(value))))
    .default(fallback);

export const listInput = {
  page: clampedInt(1, MAX_PAGE, PAGINATION.DEFAULT_PAGE),
  pageSize: clampedInt(
    PAGINATION.MIN_PAGE_SIZE,
    PAGINATION.MAX_PAGE_SIZE,
    PAGINATION.DEFAULT_PAGE_SIZE,
  ),
  search: z
    .string()
    .transform((value) =>
      value.replaceAll("\0", "").trim().slice(0, MAX_SEARCH_LENGTH),
    )
    .default(""),
};

export const containsText = (search: string) => ({
  contains: search.replace(/[\\%_]/g, "\\$&"),
  mode: "insensitive" as const,
});
