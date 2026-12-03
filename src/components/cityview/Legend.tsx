import type { LegendItem } from "@/lib/cityview/legends";

export function Legend({
  title = "Legend",
  items,
  empty = "Select a layer to see its colour legend.",
}: {
  title?: string;
  items: LegendItem[];
  empty?: string;
}) {
  return (
    <div style={{ padding: 16 }}>
      <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 10 }}>{title}</div>
      {!items.length ? (
        <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>{empty}</p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
          {items.map((item) => (
            <li
              key={`${item.color}-${item.label}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                fontSize: 13,
                color: "var(--text-primary)",
              }}
            >
              <span
                aria-hidden
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: 3,
                  background: item.color,
                  border: "1px solid var(--border-default, #cbd0c5)",
                  flex: "0 0 auto",
                }}
              />
              <span>{item.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
