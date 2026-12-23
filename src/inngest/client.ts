import { Inngest } from "inngest";

export const inngest = new Inngest({
  id: "m9m",
  isDev: process.env.NODE_ENV === "production" ? false : undefined,
});
