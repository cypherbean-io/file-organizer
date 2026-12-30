// The only file that calls Rust.

import { convertFileSrc } from "@tauri-apps/api/core";

/** `http://preview.localhost/<id>/all` on Windows, `preview://localhost/<id>/all` elsewhere. */
export function previewAddress(fileId: string): string {
  return `${convertFileSrc("", "preview")}${fileId}/all`;
}

export async function fetchPreview(fileId: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(previewAddress(fileId), { signal });
  if (!response.ok) {
    throw new Error(`The preview could not be read (${response.status}).`);
  }
  return response.arrayBuffer();
}
