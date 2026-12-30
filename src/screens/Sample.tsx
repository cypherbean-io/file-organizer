import { useEffect, useState } from "react";
import { fetchPreview } from "../ipc.ts";

const SAMPLE_ID = "1";

/** Shows one image from Rust, to prove the preview path. The sort screen replaces it. */
export function Sample() {
  const [image, setImage] = useState<string>();
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    const request = new AbortController();
    let address: string | undefined;

    fetchPreview(SAMPLE_ID, request.signal)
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
    <main>
      {problem && <p role="alert">{problem}</p>}
      {image && <img src={image} alt="Sample" />}
    </main>
  );
}
