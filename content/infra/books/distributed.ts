import type { Book } from "./types.ts";
import { pytorchBook } from "./dist-pytorch.ts";
import { networkBook } from "./dist-network.ts";
import { trainingBook } from "./dist-training.ts";

export const distributedBooks: Book[] = [pytorchBook, networkBook, trainingBook];
