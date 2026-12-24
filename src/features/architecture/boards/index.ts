import type { Board } from "../types";
import { dataBoard } from "./data";
import { deliveryBoard } from "./delivery";
import { engineBoard } from "./engine";
import { systemBoard } from "./system";

export const boards: Board[] = [
  systemBoard,
  engineBoard,
  dataBoard,
  deliveryBoard,
];
