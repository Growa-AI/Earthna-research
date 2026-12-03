export function Card({
  title,
  children,
  action,
}: {
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section
      style={{
        background: "var(--surface-card)",
        border: "1px solid var(--border-subtle)",
        borderRadius: "var(--radius-lg)",
        overflow: "hidden",
      }}
    >
      {(title || action) && (
        <header
          className="g-card-testata"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            padding: "14px 16px",
          }}
        >
          <h2
            style={{
              margin: 0,
              fontSize: "var(--text-body-sm)",
              fontWeight: "var(--fw-demibold)" as unknown as number,
              letterSpacing: "var(--ls-heading)",
            }}
          >
            {title}
          </h2>
          {action}
        </header>
      )}
      <div className="g-card-corpo" style={{ padding: 16 }}>
        {children}
      </div>
    </section>
  );
}
