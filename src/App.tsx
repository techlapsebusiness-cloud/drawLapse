import { useEffect, useRef } from "react";
import { bindInput } from "./engine/input";
import { startRenderer } from "./engine/render";
import styles from "./App.module.css";

export default function App() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLCanvasElement>(null);
  const wetRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const viewport = viewportRef.current;
    const paper = paperRef.current;
    const wet = wetRef.current;
    if (!viewport || !paper || !wet) return;

    const stop = startRenderer(paper, wet, viewport);
    const unbind = bindInput(viewport);
    return () => {
      unbind();
      stop();
    };
  }, []);

  return (
    <div ref={viewportRef} className={styles.viewport}>
      <canvas ref={paperRef} className={styles.layer} />
      <canvas ref={wetRef} className={styles.layer} />
    </div>
  );
}
