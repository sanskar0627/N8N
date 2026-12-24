import type { BoardSketch } from "../types";

const requests = new Map<string, Promise<BoardSketch>>();

const requestBoard = async (id: string): Promise<BoardSketch> => {
  const response = await fetch(`/architecture/boards/${id}`);
  if (!response.ok) throw new Error(`The board "${id}" didn't load`);
  return response.json();
};

export const loadBoard = (id: string) => {
  const known = requests.get(id);
  if (known) return known;
  const request = requestBoard(id).catch((error) => {
    requests.delete(id);
    throw error;
  });
  requests.set(id, request);
  return request;
};
