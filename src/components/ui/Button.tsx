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

const VARIANT_CLASS: Record<NonNullable<Props["variant"]>, string> = {
  primary: "g-btn g-btn--primary",
  secondary: "g-btn g-btn--secondary",
  ghost: "g-btn g-btn--ghost",
  outline: "g-btn g-btn--outline",
  accent: "g-btn g-btn--accent",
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
  const cls = [VARIANT_CLASS[variant], className].filter(Boolean).join(" ");
  const style: React.CSSProperties = {
    height: 40,
    padding: "0 20px",
    fontSize: 14,
    lineHeight: 1.2,
  };

  if (href) {
    return (
      <Link
        href={href}
        className={cls}
        style={{
          ...style,
          pointerEvents: disabled ? "none" : undefined,
          opacity: disabled ? 0.4 : undefined,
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
