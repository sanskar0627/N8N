import { useRef, useState } from "react";
import type { ConnectionCheck } from "../types";
import { useTestConnection } from "./use-credentials";

export type CheckState = ConnectionCheck | { status: "checking" };

export const useConnectionChecks = () => {
  const { mutateAsync } = useTestConnection();
  const [checks, setChecks] = useState<Record<string, CheckState>>({});
  const latestRun = useRef<Record<string, number>>({});

  const runCheck = async (id: string) => {
    const run = (latestRun.current[id] ?? 0) + 1;
    latestRun.current[id] = run;
    setChecks((current) => ({ ...current, [id]: { status: "checking" } }));

    let result: ConnectionCheck;
    try {
      result = await mutateAsync({ id });
    } catch (error) {
      result = {
        status: "unknown",
        message:
          error instanceof Error ? error.message : "Couldn't test this now.",
      };
    }
    if (latestRun.current[id] === run) {
      setChecks((current) => ({ ...current, [id]: result }));
    }
  };

  return { checks, runCheck };
};
