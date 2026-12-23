import { createParser, parseAsString } from "nuqs/server";
import { PAGINATION } from "@/config/constants";

const parseAsIntegerBetween = (min: number, max: number) =>
  createParser({
    parse: (value) => {
      if (!/^\d+$/.test(value)) return null;
      const number = Number(value);
      return number >= min && number <= max ? number : null;
    },
    serialize: String,
  });

export const listParams = {
  page: parseAsIntegerBetween(1, 1_000_000)
    .withDefault(PAGINATION.DEFAULT_PAGE)
    .withOptions({ clearOnDefault: true }),
  pageSize: parseAsIntegerBetween(
    PAGINATION.MIN_PAGE_SIZE,
    PAGINATION.MAX_PAGE_SIZE,
  )
    .withDefault(PAGINATION.DEFAULT_PAGE_SIZE)
    .withOptions({ clearOnDefault: true }),
  search: parseAsString.withDefault("").withOptions({ clearOnDefault: true }),
};

export const getPageCorrection = ({
  page,
  totalPages,
}: {
  page: number;
  totalPages: number;
}) => (page > 1 && page > totalPages ? Math.max(1, totalPages) : null);
