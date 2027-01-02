// The only file that calls Rust.

import { invoke } from "@tauri-apps/api/core";

export type Kind =
  "image" | "pdf" | "text" | "document" | "audio" | "video" | "archive" | "app" | "other";

export type ListedFile = {
  id: number;
  /** For display only. Rust keeps the real name. */
  name: string;
  kind: Kind;
  /** In bytes. */
  size: number;
  /** Milliseconds since 1970, like `created`, which some drives don't record. */
  modified: number;
  created: number | null;
};

export type ListProblem =
  | { kind: "noSettings"; path: string }
  | { kind: "badSettings" | "badFolder"; path: string; reason: string }
  /** The call itself went wrong. */
  | { kind: "failed"; reason: string };

export type Listing =
  { files: ListedFile[]; problem?: undefined } | { files?: undefined; problem: ListProblem };

/** Lets Rust read the folder to sort. */
export async function listFiles(): Promise<Listing> {
  try {
    return { files: await invoke<ListedFile[]>("list_files") };
  } catch (error) {
    // Rust answers with a problem, and Tauri with a text when it refuses the call.
    return {
      problem:
        typeof error === "object" && error !== null
          ? (error as ListProblem)
          : { kind: "failed", reason: String(error) },
    };
  }
}
