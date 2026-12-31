import { useEffect, useRef, useState } from "react";
import { fetchPreview } from "../ipc.ts";
import { drawFirstPage } from "../preview/pdf.ts";

/** Shows an image and a PDF from Rust, to prove the preview path. The sort screen replaces it. */
export function Sample() {
  return (
    <main>
      <SampleImage />
      <SamplePdf />
    </main>
  );
}

function SampleImage() {
  const [image, setImage] = useState<string>();
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    const request = new AbortController();
    let address: string | undefined;

    fetchPreview("1", request.signal)
      .then((bytes) => {
        address = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
        setImage(address);
      })
      .catch((error: unknown) => {
        if (!request.signal.aborted) {
          setProblem(String(error));
        }
      });

    return () => {
      request.abort();
      if (address) {
        URL.revokeObjectURL(address);
      }
    };
  }, []);

  return (
    <figure>
      {problem && <p role="alert">{problem}</p>}
      {image && <img src={image} alt="Sample" />}
      <figcaption>Sample image</figcaption>
    </figure>
  );
}

function SamplePdf() {
  const page = useRef<HTMLDivElement>(null);
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    const request = new AbortController();

    fetchPreview("2", request.signal)
      .then(drawFirstPage)
      .then((canvas) => {
        if (!request.signal.aborted) {
          page.current?.replaceChildren(canvas);
        }
      })
      .catch((error: unknown) => {
        if (!request.signal.aborted) {
          setProblem(String(error));
        }
      });

    return () => request.abort();
  }, []);

  return (
    <figure>
      {problem && <p role="alert">{problem}</p>}
      <div ref={page} />
      <figcaption>Sample PDF</figcaption>
    </figure>
  );
}
