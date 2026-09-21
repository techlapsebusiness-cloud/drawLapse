import { useEffect, useRef, useState } from "react";

type LessonVideoProps = {
  src: string;
  poster: string;
  title: string;
  captions?: string;
};

export function LessonVideo({ src, poster, title, captions }: LessonVideoProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const reduced =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    const host = hostRef.current;
    const video = videoRef.current;
    if (!host || !video || !src || reduced) return;
    let inView = false;

    const play = (): void => {
      void video
        .play()
        .then(() => setPlaying(true))
        .catch(() => undefined);
    };
    const pause = (): void => {
      video.pause();
      setPlaying(false);
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        inView = Boolean(entry?.isIntersecting);
        if (inView && !document.hidden) play();
        else pause();
      },
      { threshold: 0.45 },
    );
    io.observe(host);

    const onVis = (): void => {
      if (document.hidden) pause();
      else if (inView) play();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [src, reduced]);

  const play = (): void => {
    const video = videoRef.current;
    if (!video || !src) return;
    void video
      .play()
      .then(() => setPlaying(true))
      .catch(() => undefined);
  };

  if (!src) {
    return (
      <div className="lessonVideo">
        <img src={poster} alt="" width={960} height={540} />
      </div>
    );
  }

  return (
    <div ref={hostRef} className="lessonVideo">
      <video ref={videoRef} muted loop playsInline preload="none" poster={poster} title={title}>
        <source src={src} type="video/mp4" />
        {captions ? <track kind="captions" src={captions} srcLang="en" label="Captions" default /> : null}
      </video>
      {!playing ? (
        <button type="button" onClick={play}>
          Play
        </button>
      ) : null}
    </div>
  );
}
