// What each key does on the sort screen.

import type { Step } from "./sorter.ts";

export type Action = Step | "reload";

export type KeyPress = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">;

const ACTIONS = new Map<string, Action>([
  ["ArrowRight", "next"],
  [" ", "next"],
  ["ArrowLeft", "previous"],
  ["F5", "reload"],
]);

export function actionFor(press: KeyPress): Action | undefined {
  if (press.ctrlKey || press.metaKey || press.altKey) {
    return undefined;
  }
  return ACTIONS.get(press.key);
}
