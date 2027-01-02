// Where you are in the folder.

export type Step = "next" | "previous";

/** Moves through `count` files. The position behind the last file is the end screen. */
export function walk(position: number, step: Step, count: number): number {
  return step === "next" ? Math.min(position + 1, count) : Math.max(position - 1, 0);
}
