import Link from "next/link";

type Props = {
  children: React.ReactNode;
  href?: string;
  onClick?: () => void;
  type?: "button" | "submit";
  variant?: "primary" | "secondary" | "ghost";
  disabled?: boolean;
  className?: string;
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
  const base: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 8,
    padding: "10px 14px",
    fontWeight: 650,
    border: "1px solid var(--border)",
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.55 : 1,
  };
  const styles: Record<string, React.CSSProperties> = {
    primary: {
      ...base,
      background: "var(--sage)",
      borderColor: "var(--sage)",
      color: "#fff",
    },
    secondary: { ...base, background: "#fff", color: "var(--ink)" },
    ghost: { ...base, background: "transparent", borderColor: "transparent" },
  };
  if (href) {
    return (
      <Link href={href} style={styles[variant]} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      style={styles[variant]}
      className={className}
    >
      {children}
    </button>
  );
}
