export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "ok" | "warn" | "danger" | "info";
}) {
  const map = {
    neutral: "g-tag g-tag--muted",
    ok: "g-tag g-tag--cream",
    warn: "g-tag g-tag--outline",
    danger: "g-tag g-tag--ink",
    info: "g-tag g-tag--outline-ink",
  }[tone];

  const toneStyle: React.CSSProperties =
    tone === "warn"
      ? { color: "var(--warning-strong, #7A5E0F)", borderColor: "var(--warning-line, #EAD9A0)", background: "var(--warning-soft, #FBF6E4)" }
      : tone === "danger"
        ? { background: "var(--status-critical)", color: "var(--growa-white)", borderColor: "transparent" }
        : {};

  return (
    <span
      className={map}
      style={{
        padding: "4px 10px",
        fontSize: 11,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        ...toneStyle,
      }}
    >
      {children}
    </span>
  );
}
