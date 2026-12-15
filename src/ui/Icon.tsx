import { ICONS, ICON_STROKE, ICON_VIEWBOX, type IconName } from "../assets/icons/icons";

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox={ICON_VIEWBOX} width="20" height="20" aria-hidden="true">
      <path d={ICONS[name]} fill="none" stroke="currentColor" strokeWidth={ICON_STROKE} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
