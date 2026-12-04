"use client";

import { useMemo, useState } from "react";
import type { LayerCatalogueRow, StudyAreaRow } from "@/lib/earthna/types";

type Scope = "doha" | "qatar";

type Props = {
  layers: LayerCatalogueRow[];
  studyAreas: StudyAreaRow[];
  modeId: string | null;
  onToggleMode: (id: string) => void;
  scope: Scope;
  onScope: (s: Scope) => void;
  year: number;
  onYear: (y: number) => void;
  season: string;
  onSeason: (s: string) => void;
  opacity: number;
  onOpacity: (n: number) => void;
  edgeWidth: number;
  onEdgeWidth: (n: number) => void;
  groundEdges: boolean;
  onGroundEdges: (v: boolean) => void;
  buildingEdges: boolean;
  onBuildingEdges: (v: boolean) => void;
  role: string | null;
  onCollapse?: () => void;
};

function Section({
  id,
  title,
  hint,
  open,
  onToggle,
  children,
  badge,
}: {
  id: string;
  title: string;
  hint?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  badge?: string;
}) {
  return (
    <section className="cv-side__section" data-section={id}>
      <button
        type="button"
        className="cv-side__section-head"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span className="cv-side__section-title">
          {title}
          {badge ? <span className="cv-side__badge">{badge}</span> : null}
        </span>
        {hint ? <span className="cv-side__section-hint">{hint}</span> : null}
        <span className="cv-side__chevron" aria-hidden>
          {open ? "−" : "+"}
        </span>
      </button>
      {open ? <div className="cv-side__section-body">{children}</div> : null}
    </section>
  );
}

export function SideMenu({
  layers,
  studyAreas,
  modeId,
  onToggleMode,
  scope,
  onScope,
  year,
  onYear,
  season,
  onSeason,
  opacity,
  onOpacity,
  edgeWidth,
  onEdgeWidth,
  groundEdges,
  onGroundEdges,
  buildingEdges,
  onBuildingEdges,
  role,
  onCollapse,
}: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState({
    layers: true,
    time: true,
    display: false,
    areas: false,
  });
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const active = useMemo(
    () => (modeId ? layers.find((l) => l.mode_id === modeId) ?? null : null),
    [layers, modeId],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return layers;
    return layers.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.group_name.toLowerCase().includes(q) ||
        l.tag.toLowerCase().includes(q),
    );
  }, [layers, query]);

  const groups = useMemo(() => {
    const order: string[] = [];
    for (const l of filtered) {
      if (!order.includes(l.group_name)) order.push(l.group_name);
    }
    return order;
  }, [filtered]);

  function toggleSection(key: keyof typeof open) {
    setOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function toggleGroup(g: string) {
    setCollapsedGroups((prev) => ({ ...prev, [g]: !prev[g] }));
  }

  return (
    <aside className="cv-side" aria-label="Map controls">
      <header className="cv-side__header">
        <div className="cv-side__header-top">
          <div>
            <div className="cv-side__eyebrow">Workspace</div>
            <h2 className="cv-side__title">Map controls</h2>
          </div>
          {onCollapse ? (
            <button
              type="button"
              className="cv-panel-toggle"
              onClick={onCollapse}
              title="Hide controls"
              aria-label="Hide controls panel"
            >
              ‹
            </button>
          ) : null}
        </div>
        <p className="cv-side__active">
          {active ? (
            <>
              <span className="cv-side__swatch" style={{ background: active.color }} />
              <span>{active.name}</span>
            </>
          ) : (
            <span className="cv-side__muted">No thematic layer · city base only</span>
          )}
        </p>
      </header>

      <div className="cv-side__block">
        <div className="cv-side__label">Area</div>
        <div className="cv-side__segment" role="group" aria-label="Map area">
          {(["doha", "qatar"] as const).map((s) => (
            <button
              key={s}
              type="button"
              className={`cv-side__segment-btn${scope === s ? " is-on" : ""}`}
              aria-pressed={scope === s}
              onClick={() => onScope(s)}
            >
              {s === "doha" ? "Doha 3D" : "Qatar"}
            </button>
          ))}
        </div>
        <p className="cv-side__help">
          {scope === "doha" ? "West Bay scene · building edges" : "National top-down frame"}
        </p>
      </div>

      <Section
        id="layers"
        title="Layers"
        hint="One active overlay"
        badge={`${filtered.length}`}
        open={open.layers}
        onToggle={() => toggleSection("layers")}
      >
        <label className="cv-side__search">
          <span className="sr-only">Search layers</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search layers…"
            type="search"
          />
        </label>

        {groups.length === 0 ? (
          <p className="cv-side__empty">No layers match “{query}”.</p>
        ) : (
          groups.map((g) => {
            const items = filtered.filter((l) => l.group_name === g);
            const collapsed = !!collapsedGroups[g];
            return (
              <div key={g} className="cv-side__group">
                <button
                  type="button"
                  className="cv-side__group-head"
                  aria-expanded={!collapsed}
                  onClick={() => toggleGroup(g)}
                >
                  <span>{g}</span>
                  <span className="cv-side__group-count">{items.length}</span>
                </button>
                {!collapsed && (
                  <ul className="cv-side__layer-list">
                    {items.map((l) => {
                      const on = modeId === l.mode_id;
                      return (
                        <li key={l.id}>
                          <button
                            type="button"
                            className={`cv-side__layer${on ? " is-on" : ""}`}
                            aria-pressed={on}
                            title={on ? "Turn layer off" : "Turn layer on"}
                            onClick={() => onToggleMode(l.mode_id)}
                          >
                            <span
                              className="cv-side__layer-check"
                              aria-hidden
                              data-on={on ? "1" : "0"}
                            />
                            <span className="cv-side__layer-main">
                              <span className="cv-side__layer-name">{l.name}</span>
                              <span className="cv-side__layer-meta">
                                <span className="cv-side__pill">{l.tag}</span>
                                <span className="cv-side__status" data-status={l.status}>
                                  {l.status}
                                </span>
                              </span>
                            </span>
                            <span
                              className="cv-side__swatch cv-side__swatch--lg"
                              style={{ background: l.color }}
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })
        )}
      </Section>

      <Section
        id="time"
        title="Time window"
        hint="Satellite & thermal"
        open={open.time}
        onToggle={() => toggleSection("time")}
      >
        <div className="cv-side__fields">
          <label className="cv-side__field">
            <span>Year</span>
            <input
              type="number"
              min={2017}
              max={2026}
              value={year}
              onChange={(e) => onYear(Number(e.target.value))}
            />
          </label>
          <label className="cv-side__field">
            <span>Season</span>
            <select value={season} onChange={(e) => onSeason(e.target.value)}>
              <option value="summer">Summer</option>
              <option value="winter">Winter</option>
              <option value="annual">Annual</option>
            </select>
          </label>
        </div>
        <p className="cv-side__help">
          Applies to Planetary Computer layers. CGIS inventory stays current published records.
        </p>
      </Section>

      <Section
        id="display"
        title="Appearance"
        hint="Opacity & edges"
        open={open.display}
        onToggle={() => toggleSection("display")}
      >
        <label className="cv-side__field">
          <span className="cv-side__field-row">
            Thematic opacity <strong>{opacity}%</strong>
          </span>
          <input
            type="range"
            min={20}
            max={100}
            value={opacity}
            onChange={(e) => onOpacity(Number(e.target.value))}
          />
        </label>
        <label className="cv-side__field">
          <span className="cv-side__field-row">
            Edge weight <strong>{edgeWidth.toFixed(1)}</strong>
          </span>
          <input
            type="range"
            min={0.7}
            max={3}
            step={0.1}
            value={edgeWidth}
            onChange={(e) => onEdgeWidth(Number(e.target.value))}
          />
        </label>
        <label className="cv-side__check">
          <input
            type="checkbox"
            checked={buildingEdges}
            onChange={(e) => onBuildingEdges(e.target.checked)}
          />
          Black 3D building edges
        </label>
        <label className="cv-side__check">
          <input
            type="checkbox"
            checked={groundEdges}
            onChange={(e) => onGroundEdges(e.target.checked)}
          />
          Roads, parks &amp; water outlines
        </label>
      </Section>

      <Section
        id="areas"
        title="Study areas"
        hint={`${studyAreas.length} envelopes`}
        open={open.areas}
        onToggle={() => toggleSection("areas")}
      >
        <ul className="cv-side__areas">
          {studyAreas.map((a) => (
            <li key={a.id} className="cv-side__area">
              <strong>{a.name}</strong>
              <span>
                {a.kind} · {a.is_official ? "official" : "preliminary"}
              </span>
              {a.notes ? <span className="cv-side__help">{a.notes}</span> : null}
            </li>
          ))}
        </ul>
      </Section>

      <footer className="cv-side__footer">
        <div className="cv-side__label">Data boundary</div>
        <p>
          Validated products publish into <code>earthna.*</code> on growagov. Live CGIS/Esri stay
          reference until EO workers release validated layers.
        </p>
        <p className="cv-side__role">Role · {role?.replace(/^cityview_/, "") ?? "none"}</p>
      </footer>
    </aside>
  );
}
