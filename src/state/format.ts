// How the card words what it knows about a file. Numbers and dates follow the system's language.

import type { Kind } from "../ipc.ts";

const UNITS = ["kilobyte", "megabyte", "gigabyte", "terabyte"] as const;

/** In steps of 1000, as macOS and most Linux desktops count. */
export function formatSize(bytes: number, locale?: string): string {
  if (bytes < 1000) {
    return new Intl.NumberFormat(locale, {
      style: "unit",
      unit: "byte",
      unitDisplay: "long",
    }).format(bytes);
  }
  let value = bytes / 1000;
  let unit = 0;
  // From here on it would be rounded up to 1000.
  while (value >= 999.95 && unit < UNITS.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: UNITS[unit],
    maximumFractionDigits: 1,
  }).format(value);
}

/** `time` is in milliseconds since 1970. */
export function formatTime(time: number | null, locale?: string, timeZone?: string): string {
  const date = new Date(time ?? Number.NaN);
  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(date);
}

const NOUNS: Record<Kind, string> = {
  image: "image",
  pdf: "document",
  text: "text file",
  document: "document",
  audio: "audio file",
  video: "video",
  archive: "archive",
  app: "app or installer",
  other: "file",
};

/** For example "PNG image". */
export function typeName(name: string, kind: Kind): string {
  const noun = NOUNS[kind];
  const extension = /\.([a-z0-9]{1,10})$/i.exec(name)?.[1];
  return extension
    ? `${extension.toUpperCase()} ${noun}`
    : noun.charAt(0).toUpperCase() + noun.slice(1);
}
