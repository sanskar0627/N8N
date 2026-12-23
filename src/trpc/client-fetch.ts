export const CONNECTION_ERROR_MESSAGE =
  "Can't reach M9M. Check your internet connection and try again.";

export const fetchWithClearErrors: typeof fetch = async (input, init) => {
  try {
    return await fetch(input, init);
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new Error(CONNECTION_ERROR_MESSAGE, { cause: error });
  }
};
