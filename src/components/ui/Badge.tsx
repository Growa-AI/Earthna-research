export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "ok" | "warn" | "danger" | "info";
}) {
  const colors = {
    neutral: { bg: "#edf2ea", color: "#334038" },
    ok: { bg: "#e5f3e4", color: "#1f5b2f" },
    warn: { bg: "#fff4df", color: "#7a5410" },
    danger: { bg: "#fde8e8", color: "#8b1e1e" },
    info: { bg: "#e8f0fb", color: "#1e3f74" },
  }[tone];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        borderRadius: 999,
        padding: "3px 9px",
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: 0.2,
        background: colors.bg,
        color: colors.color,
      }}
    >
      {children}
    </span>
  );
}
