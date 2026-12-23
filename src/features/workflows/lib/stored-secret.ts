export const STORED_SECRET_FLAG = "hasStoredSecret";

export const hasStoredSecret = (data: Record<string, unknown> | undefined) =>
  data?.[STORED_SECRET_FLAG] === true;
