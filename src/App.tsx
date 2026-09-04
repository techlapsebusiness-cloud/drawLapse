import { useEffect, useRef } from "react";
import { bindInput } from "./engine/input";
import { startRenderer } from "./engine/render";
import { Toolbar } from "./ui/Toolbar";
import { useUI } from "./ui/store";
import styles from "./App.module.css";

export default function App() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLCanvasElement>(null);
  const wetRef = useRef<HTMLCanvasElement>(null);
  const tool = useUI((s) => s.tool);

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
    <div className={styles.shell}>
      <div ref={viewportRef} className={styles.viewport} data-tool={tool}>
        <canvas ref={paperRef} className={styles.layer} />
        <canvas ref={wetRef} className={styles.layer} />
      </div>
      <Toolbar />
    </div>
  );
}
