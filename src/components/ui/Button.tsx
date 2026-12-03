import Link from "next/link";

type Props = {
  children: React.ReactNode;
  href?: string;
  onClick?: () => void;
  type?: "button" | "submit";
  variant?: "primary" | "secondary" | "ghost" | "outline" | "accent";
  disabled?: boolean;
  className?: string;
};

/** Inline colours so unlayered `a { color: inherit }` cannot blank the label. */
const VARIANT_STYLE: Record<NonNullable<Props["variant"]>, React.CSSProperties> = {
  primary: {
    background: "var(--growa-ink)",
    color: "#FFFFFF",
    borderColor: "var(--growa-ink)",
  },
  secondary: {
    background: "var(--growa-stone-100)",
    color: "var(--growa-ink)",
    borderColor: "transparent",
  },
  ghost: {
    background: "transparent",
    color: "var(--growa-ink)",
    borderColor: "transparent",
  },
  outline: {
    background: "transparent",
    color: "var(--growa-sage-700)",
    borderColor: "var(--growa-sage)",
  },
  accent: {
    background: "var(--growa-cream)",
    color: "var(--growa-ink)",
    borderColor: "transparent",
  },
};

export function Button({
  children,
  href,
  onClick,
  type = "button",
  variant = "primary",
  disabled,
  className,
}: Props) {
  const cls = ["g-btn", className].filter(Boolean).join(" ");
  const style: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 40,
    padding: "0 20px",
    fontSize: 14,
    lineHeight: 1.2,
    fontWeight: 500,
    borderRadius: 999,
    border: "1px solid transparent",
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.4 : 1,
    textDecoration: "none",
    whiteSpace: "nowrap",
    ...VARIANT_STYLE[variant],
  };

  if (href) {
    return (
      <Link
        href={href}
        className={cls}
        style={{
          ...style,
          pointerEvents: disabled ? "none" : undefined,
        }}
        aria-disabled={disabled || undefined}
      >
        {children}
      </Link>
    );
  }

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cls}
      style={style}
    >
      {children}
    </button>
  );
}
