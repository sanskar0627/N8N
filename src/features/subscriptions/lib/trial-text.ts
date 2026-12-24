import { PRO_TRIAL_DAYS } from "@/config/constants";

const DAY_MS = 24 * 60 * 60_000;

export const TRY_PRO_LABEL = `Get ${PRO_TRIAL_DAYS} days free`;

export const describeTimeLeft = (endsAt: Date, now = Date.now()) => {
  const days = Math.max(1, Math.ceil((endsAt.getTime() - now) / DAY_MS));
  return days === 1 ? "Last day" : `${days} days left`;
};
