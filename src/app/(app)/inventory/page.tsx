import { InventoryBrowser } from "@/components/inventory/InventoryBrowser";

export default function InventoryPage() {
  return (
    <div style={{ padding: 24, maxWidth: 1100, margin: "0 auto", display: "grid", gap: 14 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 28 }}>National inventory</h1>
        <p style={{ margin: "8px 0 0", color: "var(--muted)" }}>
          Search Earthna green-space polygons stored in growagov. Official CGIS live browsing remains
          available in the CityView map workspace.
        </p>
      </div>
      <InventoryBrowser />
    </div>
  );
}
