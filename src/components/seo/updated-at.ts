import { publicPages } from "@/features/public/pages";

export const getUpdatedAt = (path: string) =>
  publicPages.find((page) => page.path === path)?.updatedAt;
