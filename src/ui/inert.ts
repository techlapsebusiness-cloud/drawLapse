/** React 18 has no typed `inert` prop; an empty string renders the boolean attribute. */
export function inertProps(on: boolean): Record<string, string> {
  return on ? { inert: "" } : {};
}
