import { captureLandingParams, track } from "../analytics";

export function CanvasCta({
  className,
  children,
}: {
  className?: string;
  children: string;
}) {
  return (
    <a
      className={className}
      href="/canvas"
      onClick={() => {
        captureLandingParams();
        track("landing_cta_click");
      }}
    >
      {children}
    </a>
  );
}
