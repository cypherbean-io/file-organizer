import type { Kind } from "../ipc.ts";

const PAGE = "M6 2.5h8l4.5 4.5v14.5H6zM14 2.5V7h4.5";

/** One outline per type, on a grid of 24 by 24. */
const OUTLINES: Record<Kind, string> = {
  image: "M3 4.5h18v15H3zM3 17l5.5-6 4.5 5 3-3 5 4.5M15.5 8.5h.01",
  pdf: `${PAGE}M9.5 18v-7h2.75a2 2 0 0 1 0 4H9.5`,
  text: `${PAGE}M9 11h6.5M9 14h6.5M9 17h4`,
  document: `${PAGE}M9 11h6.5v6H9zM9 14h6.5`,
  audio:
    "M9 18V5l11-2v13M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM20 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
  video: "M3 4.5h18v15H3zM10 9v6l5-3z",
  archive: "M3 4h18v4H3zM4.5 8v12h15V8M10 12h4",
  app: "M12 3v11M8 10.5l4 4 4-4M4 16v4.5h16V16",
  other: PAGE,
};

export function FileIcon({ kind }: { kind: Kind }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={OUTLINES[kind]} />
    </svg>
  );
}
