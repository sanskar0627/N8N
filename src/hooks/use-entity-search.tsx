import { useEffect, useRef, useState } from "react";
import { PAGINATION } from "@/config/constants";

interface UseEntitySearchProps {
  params: { search: string };
  setParams: (params: { search: string; page: number }) => unknown;
  debounceMs?: number;
}

export function useEntitySearch({
  params,
  setParams,
  debounceMs = 300,
}: UseEntitySearchProps) {
  const [value, setValue] = useState(params.search);
  const committed = useRef(params.search);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (params.search === committed.current) return;
    clearTimeout(timer.current);
    committed.current = params.search;
    setValue(params.search);
  }, [params.search]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const commit = (search: string) => {
    if (search === committed.current) return;
    committed.current = search;
    setParams({ search, page: PAGINATION.DEFAULT_PAGE });
  };

  const onSearchChange = (next: string) => {
    setValue(next);
    clearTimeout(timer.current);

    const search = next.trim();
    if (search === "") {
      commit("");
      return;
    }

    timer.current = setTimeout(() => commit(search), debounceMs);
  };

  return { searchValue: value, onSearchChange };
}
