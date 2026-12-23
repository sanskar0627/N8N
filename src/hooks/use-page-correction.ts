import { useEffect, useRef } from "react";
import { getPageCorrection } from "./list-params";

export const usePageCorrection = (
  { page, totalPages }: { page: number; totalPages: number },
  setPage: (page: number) => void,
) => {
  const correction = getPageCorrection({ page, totalPages });
  const latestSetPage = useRef(setPage);

  useEffect(() => {
    latestSetPage.current = setPage;
  });

  useEffect(() => {
    if (correction !== null) latestSetPage.current(correction);
  }, [correction]);
};
