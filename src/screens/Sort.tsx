import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { type ListedFile, type Listing, type ListProblem, listFiles } from "../ipc.ts";
import { formatSize, formatTime, typeName } from "../state/format.ts";
import { actionFor } from "../state/keys.ts";
import { walk } from "../state/sorter.ts";
import { FileIcon } from "./FileIcon.tsx";

/** Shows the files of the folder to sort, one at a time. */
export function Sort() {
  /** Nothing while Rust reads the folder. */
  const [listing, setListing] = useState<Listing>();
  const [position, setPosition] = useState(0);
  const latestRead = useRef(0);
  const count = listing?.files?.length ?? 0;

  const read = useCallback(async () => {
    latestRead.current += 1;
    const thisRead = latestRead.current;
    setListing(undefined);
    setPosition(0);
    const result = await listFiles();
    // An earlier read can finish last.
    if (thisRead === latestRead.current) {
      setListing(result);
    }
  }, []);

  useEffect(() => {
    read();
  }, [read]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = actionFor(event);
      // Space also presses a button that has the focus.
      if (!action || (event.key === " " && event.target instanceof HTMLButtonElement)) {
        return;
      }
      // The web engine would scroll, or load the page again.
      event.preventDefault();
      // A held key counts once.
      if (event.repeat) {
        return;
      }
      if (action === "reload") {
        read();
      } else {
        setPosition((current) => walk(current, action, count));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [count, read]);

  if (!listing) {
    return <Message title="Reading the folder…" />;
  }
  if (listing.problem) {
    return <Problem problem={listing.problem} />;
  }
  const file = listing.files[position];
  if (!file) {
    return <End count={count} onRestart={() => setPosition(0)} />;
  }
  return <Card file={file} position={position} count={count} />;
}

function Card({ file, position, count }: { file: ListedFile; position: number; count: number }) {
  return (
    <main>
      <FileIcon kind={file.kind} />
      <h1>{file.name}</h1>
      <dl>
        <Fact name="Type">{typeName(file.name, file.kind)}</Fact>
        <Fact name="Size">{formatSize(file.size)}</Fact>
        <Fact name="Modified">{formatTime(file.modified)}</Fact>
        <Fact name="Created">{formatTime(file.created)}</Fact>
      </dl>
      <p className="counter">
        {(position + 1).toLocaleString()} of {count.toLocaleString()}
      </p>
      <p className="hint">→ or Space: next file. ←: previous file. F5: read the folder again.</p>
    </main>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function End({ count, onRestart }: { count: number; onRestart: () => void }) {
  if (count === 0) {
    return <Message title="There are no files to sort in this folder" />;
  }
  return (
    <Message title="That was the last file">
      <p>
        {count === 1 ? "1 file remains" : `${count.toLocaleString()} files remain`} in the folder.
      </p>
      <button type="button" onClick={onRestart}>
        Start over
      </button>
    </Message>
  );
}

function Problem({ problem }: { problem: ListProblem }) {
  switch (problem.kind) {
    // Until the app has a setup screen (S11), people write this file by hand.
    case "noSettings":
      return (
        <Message title="Choose a folder to sort">
          <p>Create this file, then press F5:</p>
          <p className="path">{problem.path}</p>
          <p>It names the folder by its full path. On Windows, write C:/Users/you/Downloads.</p>
          <pre>{'{ "v": 1, "source": "/Users/you/Downloads" }'}</pre>
        </Message>
      );
    case "badSettings":
      return (
        <Message title="The settings can't be used">
          <p className="path">{problem.path}</p>
          <p>{problem.reason}</p>
          <p>Correct the file, then press F5.</p>
        </Message>
      );
    case "badFolder":
      return (
        <Message title="The folder can't be read">
          <p className="path">{problem.path}</p>
          <p>{problem.reason}</p>
          <p>Press F5 to try again.</p>
        </Message>
      );
    case "failed":
      return (
        <Message title="Something went wrong">
          <p>{problem.reason}</p>
        </Message>
      );
  }
}

function Message({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main>
      <h1>{title}</h1>
      {children}
    </main>
  );
}
