# Growa CityView — Productization Plan

**Status:** Architecture / delivery plan (not an implemented release)  
**Baseline:** Growa CityView V18 interactive prototype  
**Contractual reference:** Qatar Foundation / Earthna SOW — *Resilient Urban Green Spaces in Hot and Arid Regions*  
**Target delivery:** January 2027 (SOW)

This document explains how to turn the current standalone HTML preview into a deliverable product that can satisfy the Earthna research workflow and the CityView-equivalent tenant requirement.

---

## 1. What exists today

V18 is a **self-contained browser prototype**:

| Layer | Current state |
|---|---|
| Runtime | Single HTML file with embedded CSS/JS; ArcGIS Maps SDK 4.34 from CDN |
| Backend | None |
| Database | None |
| Auth / tenant | None (optional Esri API key kept only in the page session) |
| Analytics | Client-side exploratory NDVI/NDMI/LST, Gi*, UTFVI, display-only super-resolution |
| Official GIS | Live CGIS FeatureLayer queries + national inventory search/fly-to |
| Research products | Import-only GeoJSON attributes (`typology`, `canopy_pct`, `dpc_pct`, …) |
| Hosting model | Open the file locally or publish as static HTTPS demo |

**What V18 already proves well**

- Credible 2D/3D geospatial workspace UX (Layers, Bounds, Time, Display, Data)
- National inventory browsing against official CGIS services
- Thematic projection onto the Esri city scene, persistent building edges, mobile profiles
- Schema hooks for the exact research attributes the tender requires

**What V18 explicitly is not**

- A validated 1 m Doha green-space inventory
- A 10-year UHI / connectivity science product
- An authenticated Earthna tenant with 6-month operational access
- A reproducible server-side EO pipeline or CityView commercial platform integration

---

## 2. What “product” means for this tender

The SOW / BOQ requires five product lines, not a prettier demo:

1. **Global spotting / national framing** — green-area fraction, seasonal NDVI, national LST hotspots, land-use context
2. **Doha 1 m inventory** — polygons + three satellite typologies (linear connectors, wide green axes, networked green)
3. **Per-polygon science pack** — physiognomy, water-use signature, vegetation type, canopy, historic change, biomass/carbon proxy, cooling delta, dPC / MESH / patch density, full UHI stack
4. **CityView viewer + Phase 1 dashboard + 6 months access**
5. **Methodology + Phase 1 report**

V18 covers only the interactive shell and live-service previews for parts of (1) and (4). The product is complete when (2)–(5) are generated, versioned, hosted, and accepted.

---

## 3. Target architecture

Separate **three planes**. Do not keep growing the HTML monolith.

```text
┌────────────────────────────────────────────────────────────┐
│  A. Product app (Growa Next.js tenant)                     │
│     Auth · RBAC · CityView-equivalent workspace · dashboards│
└───────────────▲───────────────────────────────▲────────────┘
                │ secured APIs / services       │
┌───────────────┴──────────────┐  ┌─────────────┴────────────┐
│  B. Geospatial data platform │  │  C. EO / research workers │
│  PostGIS inventory           │  │  VHR 1 m segmentation     │
│  COG / tile services         │◄─│  10y LST / NDVI stacks    │
│  Feature / Scene layers      │  │  connectivity + UHI jobs  │
│  Provenance + quality flags  │  │  reproducible artifacts   │
└──────────────────────────────┘  └──────────────────────────┘
```

### A. Product app

- Integrate the V18 workspace into the existing Growa Qatar Gov / Next.js platform.
- Server-managed Esri credentials; never embed unrestricted keys in public HTML.
- Earthna tenant: login, role-based layer access, audit of exports, session policy.
- Phase 1 dashboard pack: national framing KPIs, Doha inventory summary, district cooling, top-200 polygons, source/provenance panels.
- Operational hosting for **6 months after final report**, with monitoring and support runbook.

### B. Data platform

- **PostGIS** as system of record for green-space polygons and attributes.
- Distinguish entity types that V18 already warns about:
  - legal/cadastral parcel ≠ mapped vegetation patch ≠ planned green zone ≠ named landmark point
- Object storage for source imagery and derived COGs; XYZ/PMTiles or ArcGIS image services for display.
- Publish queryable FeatureLayers / SceneLayers with precomputed `YEAR` / `SEASON` fields (V18 settings already anticipate this).
- Documented read APIs for inventory search, geometry, stats, authorized bulk export (>12k records).

### C. Research workers

Move every scientifically claimed metric out of the browser:

| Product | Browser preview (V18) | Production worker |
|---|---|---|
| Green inventory 1 m | Official CGIS polygons + GeoJSON import | Licensed VHR + GeoAI segmentation + independent validation |
| Typology / physiognomy / water signature | Display if imported | Satellite-defensible classifiers with documented rules |
| NDVI / NDMI / land cover | Live Esri imagery windows | Harmonized composites, cloud/shadow masks, provenance |
| LST / Gi* / UTFVI | Exploratory local math | 10-year stack, significance, district and top-200 cooling |
| Connectivity | `dpc_pct` import only | dPC, MESH, patch density under approved ecological assumptions |
| Display SR | Cubic B-spline up to 8× | Keep as visualization only; never label as measurement |

Recommended stack options already named in the README: Python, Google Earth Engine, Azure workers, PostGIS, cloud object storage.

---

## 4. Implementation phases

### P0 — Product foundations (unblock hosting & trust)

1. Extract V18 into a Next.js app module (map shell, panels, inventory dialog).
2. Add authentication, environment-based Esri/CGIS config, HTTPS deploy.
3. Automate the README acceptance checks as a smoke suite against live services.
4. Freeze public wording: exploratory vs validated; remove any path that can be read as research-grade when data are preview-only.

**Exit criteria:** Earthna can open a private URL, sign in, and use the current live layers without local HTML or client-side secrets.

### P1 — Data platform (unblock durable products)

1. Design inventory schema matching V18 import properties + SOW fields.
2. Ingest CGIS baselines as reference layers (not as the 1 m product).
3. Stand up PostGIS + object storage + publishing pipeline for Feature/Scene services.
4. Replace browser export limits with authorized server batch export.

**Exit criteria:** Viewer reads inventory and rasters from Growa-controlled services, not only ad-hoc live mosaics.

### P2 — EO / research production (unblock tender science)

1. Lock licensed 1 m imagery and official Doha AOI (replace the preliminary metro rectangle).
2. Produce Doha polygon inventory + three typologies; QA against field/independent sample.
3. Build national framing products and the 10-year UHI pack.
4. Compute per-polygon attributes and ecological indices; attach quality/uncertainty flags.
5. Precompute building-context fields into an authorized SceneLayer where 3D tint is required.

**Exit criteria:** Every SOW science bullet has a versioned artifact with methodology reference; viewer modes switch from `IMPORT` stubs to published products.

### P3 — Tender delivery package

1. CityView-equivalent tenant + Phase 1 dashboards.
2. Methodology document + Phase 1 report (findings, spatial insights, policy implications).
3. SAT, training, warranty/access plan for 6 months post-report.
4. Written client confirmation that Growa’s viewer is accepted as CityView equivalent **or** integration onto the client’s CityView tenant.

**Exit criteria:** BOQ lines can be marked delivered with evidence packs, not demos.

---

## 5. Decisions that must be closed early

| Decision | Why it blocks productization |
|---|---|
| CityView equivalence vs native CityView tenant | BOQ explicitly names CityView; V18 is a Growa viewer |
| VHR / CGIS / Esri commercial licenses | 1 m inventory and 3D reuse are rights-bound |
| Official Doha metropolitan AOI | All metro KPIs are wrong if the rectangle stays preliminary |
| Inventory data model & typology rules | UI already expects properties the pipeline must generate |
| Where compute runs (GEE vs Azure vs hybrid) | Determines cost, reproducibility, and IP posture |
| Acceptance metrics for 1 m inventory | Without accuracy targets, “complete” is undefined |

---

## 6. Mapping V18 code → product modules

Keep these responsibilities; relocate them:

| V18 identifier | Product home |
|---|---|
| `connect`, SceneView, projection, edges, cartography | Client map SDK package |
| `GOV*`, `INV*` | Client against Growa Feature services + thin BFF for large exports |
| `fetchRaster`, `stats`, `derive`, `reconstruct*` | Workers + precomputed tiles; client keeps legend/display only |
| `geoRenderer` / import modes | Primary path = published inventory service; import remains admin/QA tool |
| Settings API key / scene fields | Server env + org identity; SceneLayer field templates stay |
| Brand / responsive shell | Growa design system in Next.js |

---

## 7. First technical move (recommended)

Do **not** add more science features to the HTML file.

1. Scaffold `apps/cityview` in the Growa platform and port the V18 UI shell.
2. Freeze `docs/inventory-schema.md` from the SOW + V18 GeoJSON properties.
3. Run a **pilot AOI** (e.g. West Bay / Aspire) through a minimal EO job that outputs:
   - validated polygons GeoJSON with typology + canopy + cooling placeholders
   - one COG LST/NDVI pair
4. Point the product viewer at those artifacts.

That converts V18 from “the product” into “the client of the product,” which is the only path that can meet the tender without overselling browser previews.

---

## 8. Success definition

CityView is a product when all of the following are true:

- Earthna users access a secured tenant for the contracted period
- Doha 1 m inventory and national framing products are versioned, licensed, and documented
- UHI, connectivity and per-polygon metrics are reproducible outside the browser
- Exports and dashboards carry provenance, not `EXPLORATORY_NOT_VALIDATED` as the only label
- Client acceptance (SAT) covers science, platform and support — not only a visual demo

Until then, V18 remains a high-value **prototype and UX reference**, correctly labeled as such in the README.
