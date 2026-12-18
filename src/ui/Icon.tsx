import { ICONS, ICON_STROKE, ICON_VIEWBOX, type IconName } from "../assets/icons/icons";

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox={ICON_VIEWBOX} style={{ width: "var(--icon, 20px)", height: "var(--icon, 20px)" }} aria-hidden="true">
      <path d={ICONS[name]} fill="none" stroke="currentColor" strokeWidth={ICON_STROKE} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
