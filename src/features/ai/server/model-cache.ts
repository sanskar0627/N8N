import type { AiModel } from "../providers";
import { ModelListError } from "./fetch-models";

const FRESH_MS = 20 * 60_000;
const MAX_LISTS = 200;

type CachedList = { models: AiModel[]; loadedAt: number };

export const createModelCache = (now: () => number = Date.now) => {
  const lists = new Map<string, CachedList>();
  const loading = new Map<string, Promise<AiModel[]>>();

  const store = (key: string, models: AiModel[]) => {
    lists.delete(key);
    lists.set(key, { models, loadedAt: now() });
    if (lists.size > MAX_LISTS) {
      const oldest = lists.keys().next().value;
      if (oldest !== undefined) lists.delete(oldest);
    }
  };

  return {
    getFresh: (key: string) => {
      const list = lists.get(key);
      return list && now() - list.loadedAt < FRESH_MS ? list.models : null;
    },
    load: (key: string, fetchList: () => Promise<AiModel[]>) => {
      const running = loading.get(key);
      if (running) return running;
      const request = fetchList()
        .then((models) => {
          store(key, models);
          return models;
        })
        .catch((error) => {
          const isRejected =
            error instanceof ModelListError && error.problem === "rejected";
          const older = lists.get(key);
          if (older && !isRejected) return older.models;
          throw error;
        })
        .finally(() => loading.delete(key));
      loading.set(key, request);
      return request;
    },
  };
};
