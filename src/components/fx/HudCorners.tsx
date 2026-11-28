/** Sci-fi corner brackets for a panel. Place inside a `relative` container. */
export default function HudCorners({
  color = "rgb(var(--glow-rgb)/0.75)",
  size = 14,
  inset = -1,
  pulse = false,
}: {
  color?: string;
  size?: number;
  inset?: number;
  pulse?: boolean;
}) {
  const corner = (pos: React.CSSProperties, sides: ("Top" | "Right" | "Bottom" | "Left")[]): React.CSSProperties => {
    const s: React.CSSProperties = { ...pos, width: size, height: size, borderColor: color, borderStyle: "solid", borderWidth: 0 };
    for (const side of sides) (s as Record<string, unknown>)[`border${side}Width`] = 2;
    s.filter = `drop-shadow(0 0 4px ${color})`;
    return s;
  };
  const cls = "pointer-events-none absolute";
  return (
    <span aria-hidden className={pulse ? "hud-pulse" : undefined}>
      <span className={`${cls} rounded-tl-[6px]`} style={corner({ top: inset, left: inset }, ["Top", "Left"])} />
      <span className={`${cls} rounded-tr-[6px]`} style={corner({ top: inset, right: inset }, ["Top", "Right"])} />
      <span className={`${cls} rounded-bl-[6px]`} style={corner({ bottom: inset, left: inset }, ["Bottom", "Left"])} />
      <span className={`${cls} rounded-br-[6px]`} style={corner({ bottom: inset, right: inset }, ["Bottom", "Right"])} />
    </span>
  );
}
