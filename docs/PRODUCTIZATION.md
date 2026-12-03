# Growa CityView — Productization Plan

**Status:** Architecture / delivery plan (not an implemented release)  
**Baseline:** Growa CityView V18 interactive prototype  
**Contractual reference:** Qatar Foundation / Earthna SOW — *Resilient Urban Green Spaces in Hot and Arid Regions*  
**Target delivery:** January 2027 (SOW)  
**Platform backbone:** existing Supabase project **`growagov`** (`qczaynvalytoqesfwdue`) + this repo’s Next.js CityView app  
**App guide:** [`docs/APP.md`](./APP.md)

This document explains how to turn the standalone HTML preview into a product hosted on the same identity, tenancy and ops stack as Growa Gov — not a separate Supabase project. The runnable app now lives in this repository (`npm run dev`).

---

## 1. What exists today

### V18 prototype

| Layer | Current state |
|---|---|
| Runtime | Single HTML + ArcGIS Maps SDK 4.34 CDN |
| Backend / DB / Auth | None |
| Analytics | Browser-side exploratory NDVI/NDMI/LST, Gi*, UTFVI |
| Official GIS | Live CGIS + national inventory search |
| Research products | Import-only GeoJSON attributes |
| Hosting | Local file or static demo |

### `growagov` (decision: reuse as-is)

| Asset | Already present | CityView use |
|---|---|---|
| Supabase Auth | Yes | Earthna login (invite-only) |
| `profiles` | Yes | User profile / locale |
| `organizations` | Yes | Org `Earthna` (slug `earthna`) |
| `user_organization_members` | Yes | Membership + role |
| `organization_invitations` | Yes | Invite flow for Earthna staff |
| `role_definitions` | Yes | Add CityView domain roles |
| `platform_admins` | Yes | Growa operators |
| `audit_logs` | Yes | Login/export/publish audit |
| `shared_layers` | Stub | Optional catalogue bridge — prefer `earthna.*` |
| PostGIS | Available, **not installed** | Enable in schema `extensions` |
| Storage | Project storage | Buckets `earthna-*` |
| Next.js Growa Gov | External app | Host `/cityview` module |

**Hard decision:** do **not** create `earthna-cityview` as a new Supabase project. All Auth, RLS, Storage and CityView tables live on **`growagov`**, isolated in schema `earthna` and org membership.

> Hygiene on `growagov` (tracked, not auto-fixed here): several `public` tables still have RLS disabled (`shared_layers`, commercial tables, …). CityView tables must ship with RLS + tight grants from day one; remediate shared gov tables as a parallel hardening task.

---

## 2. What “product” means for this tender

1. National framing scan  
2. Doha 1 m inventory + three typologies  
3. Per-polygon science + UHI + connectivity  
4. CityView-equivalent viewer + dashboards + **6 months access**  
5. Methodology + Phase 1 report  

---

## 3. Platform architecture on `growagov`

```text
 Clients (Earthna / Growa)
            │
            ▼
 Next.js Growa Gov  ──────── /cityview (V18 port) + dashboards
 @supabase/ssr → growagov Auth cookies / getClaims()
            │
            ├─ JWT + RLS ──────────────────────────────┐
            │                                          ▼
            │                              Supabase growagov
            │                              ├ Auth (existing)
            │                              ├ public.* tenancy
            │                              │  organizations
            │                              │  profiles
            │                              │  user_organization_members
            │                              │  organization_invitations
            │                              │  role_definitions
            │                              │  audit_logs
            │                              │  platform_admins
            │                              ├ earthna.* CityView data
            │                              │  study_areas, layer_catalogue
            │                              │  product_releases, green_spaces
            │                              │  attributes, uhi_*, export_jobs
            │                              │  access_windows
            │                              ├ Storage earthna-cog|packages|reports
            │                              └ Vault / Edge Functions
            │
            └─ service_role (server only) → Esri token proxy, EO writes
                                            Python/GEE/Azure workers
            │
            ▼
 External: Esri WebScene / Imagery · CGIS FeatureLayers
```

### 3.1 Application — CityView inside Growa Gov

| Concern | Choice |
|---|---|
| App | Growa Qatar Gov Next.js — route group `/cityview` |
| Map | ArcGIS Maps SDK (V18 SceneView workspace) |
| Supabase project | **`growagov` only** (`NEXT_PUBLIC_SUPABASE_URL` already gov) |
| Auth SSR | `@supabase/ssr`; middleware refreshes with **`getClaims()`** |
| Secrets | Esri/CGIS keys in Vercel env + Vault — never public |
| Navigation | Reuse Growa Gov shell; CityView appears only if user is member of org `earthna` (or platform admin) |

### 3.2 Login & tenancy (reuse growagov)

**Bootstrap**

1. Ensure org row: `organizations.slug = 'earthna'` (name Earthna / QF as agreed).  
2. Invite users via existing `organization_invitations` (email + role + expiry).  
3. On accept → `user_organization_members` with CityView role.  
4. Disable public signup; Earthna is invite-only like other gov tenants.

**Login UX**

| Method | When |
|---|---|
| Email + password | Default for Earthna / Growa Gov accounts |
| SSO (SAML/OIDC) | Later if QF mandates — same `growagov` Auth |

**Session**

- Cookie session shared with Growa Gov (one login → gov + CityView).  
- Authorize with verified claims + DB membership — not `user_metadata`.  
- `platform_admins` bypass org gate for Growa support, still audited.

**Roles** — extend `role_definitions` with `domain = 'cityview'` (examples):

| `role_key` | Capabilities |
|---|---|
| `cityview_viewer` | Read published layers / dashboards / inventory |
| `cityview_analyst` | + exports + QA GeoJSON upload |
| `cityview_editor` | + publish `product_releases`, manage catalogue |
| `cityview_org_admin` | + invites, access window, member roles |

Membership `user_organization_members.role` references these keys (same pattern as existing gov roles).

**6-month access window (SOW)**

```text
earthna.access_windows (
  organization_id → public.organizations,
  starts_at, ends_at, status, notes
)
```

Enforce in **both** Next.js middleware and RLS (`earthna` policies check active window for non-admins).

### 3.3 Schema layout on the same database

Keep gov CRM/ops tables in `public`. Put research/CityView data in **`earthna`**:

```text
earthna.study_areas
earthna.layer_catalogue          -- ids aligned with V18 modes
earthna.product_releases         -- versioned science packages
earthna.green_spaces             -- PostGIS MultiPolygon 4326
earthna.green_space_attributes   -- typology, canopy, water_signature, …
earthna.district_stats
earthna.uhi_products             -- metadata → Storage paths
earthna.connectivity_metrics
earthna.building_context         -- SceneLayer field references
earthna.export_jobs
earthna.access_windows
```

**RLS rules**

- RLS on every `earthna` table exposed to the API.  
- `TO authenticated` + membership in org `earthna` (join `user_organization_members`).  
- Role checks for write/export/publish.  
- `anon`: no access to `earthna.*`.  
- Workers: `service_role` from Next.js/EO only.  
- Prefer exposing `earthna` via explicit grants; do not dump raw research tables into broad `public` views without `security_invoker`.

**PostGIS on growagov**

```sql
create extension if not exists postgis with schema extensions;
```

Never install PostGIS into `public` (avoids `spatial_ref_sys` Data API exposure).

### 3.4 Storage buckets (same project)

| Bucket | Contents | Read | Write |
|---|---|---|---|
| `earthna-cog` | NDVI/LST COGs | earthna members | service_role / editor |
| `earthna-packages` | GeoJSON/GPKG exports | job owner / analyst+ | service_role |
| `earthna-reports` | Methodology + Phase 1 report | earthna members | service_role / editor |

Signed URLs minted by Route Handler / Edge Function after RLS checks.

### 3.5 API surfaces

| Surface | Role |
|---|---|
| Supabase Data API / RPC on `earthna` | Inventory search, KPIs, catalogue under RLS |
| Growa Gov Route Handlers | Esri token mint, optional CGIS proxy, export orchestration |
| Edge Functions (growagov) | Invites hooks, signed URLs if useful |
| EO workers | Long jobs → write `earthna.*` + Storage via service_role |
| Live Esri satellite / Planetary Computer / CGIS | Esri satellite ground; PC mosaics for intelligence; CGIS for official Qatar layers |

### 3.6 EO plane

Browser previews stay exploratory. Validated 1 m inventory, 10y UHI, connectivity, national framing run in workers and land as `earthna.product_releases`. Viewer switches catalogue entries from `preview` → `validated`.

---

## 4. User journeys (growagov-native)

1. Growa admin (or `cityview_org_admin`) invites `user@earthna…` into org `earthna` with role `cityview_analyst`.  
2. User signs in with email + password → Growa Gov Auth session.  
3. Middleware: `getClaims()` → membership of `earthna` + active `access_windows` → allow `/cityview`.  
4. Map loads with Esri 3D city + satellite ground; intelligence via Planetary Computer mosaics; inventory via `earthna` RPC.  
5. Export → `earthna.export_jobs` → worker → Storage package → signed download + `audit_logs`.  
6. Window expiry → middleware/RLS deny; admin extends `access_windows` without redeploy.

---

## 5. Implementation phases

### P0 — growagov foundations + locked CityView shell

1. Enable PostGIS in `extensions` on `growagov`.  
2. Create schema `earthna` + `access_windows` + empty catalogue tables.  
3. Upsert org `earthna`; add CityView rows to `role_definitions`.  
4. Storage buckets + RLS policies.  
5. Next.js `/cityview` behind existing Auth; port V18 UI.  
6. Smoke: invite → login → membership gate → scene load.

**Exit:** Earthna user signs into Growa Gov and opens CityView with live layers — no local HTML.

### P1 — Data platform in `earthna.*`

1. `green_spaces` + attributes + GIST indexes.  
2. RPC inventory search/fly-to (replace client-only index).  
3. `export_jobs` + package bucket.  
4. Esri token Route Handler.

**Exit:** Viewer reads Growa-controlled vectors under org RLS.

### P2 — EO → publish into growagov

1. Workers write validated products into `earthna` + COG buckets.  
2. Dashboard SQL views / materialized summaries.  
3. SceneLayer field publish where needed.  
4. Quality flags in UI.

**Exit:** SOW science bullets are versioned DB/Storage artifacts.

### P3 — Delivery & 6-month ops

1. Access window automation, SAT, training.  
2. Reports in `earthna-reports`.  
3. Written CityView equivalence acceptance.  
4. Support on shared Growa Gov / growagov ops.

---

## 6. Decisions (updated)

| Topic | Decision |
|---|---|
| Supabase project | **`growagov` only** |
| Isolation | Schema `earthna` + org slug `earthna` |
| Auth | Existing Growa Gov Auth / invitations |
| New Supabase project | **Rejected** |
| CityView vs native CityView product | Still needs written client acceptance |
| VHR / Esri / CGIS licenses | Still blockers for P2 |
| Official Doha AOI | Still required |
| Raster serving | Hybrid COG (Storage) + Esri where licensed |

---

## 7. V18 → growagov modules

| V18 | Home |
|---|---|
| HTML shell | Growa Gov `/cityview` |
| Scene / edges / projection | Client map package + Esri token handler |
| `GOV*` / `INV*` | `earthna` RPC + optional live CGIS |
| Raster stats / derive | EO workers → Storage / `earthna` |
| GeoJSON import | Analyst upload → stage in `earthna` |
| API key settings UI | Removed from client; server env |
| Export | `earthna.export_jobs` + Storage |
| Brand | Existing Growa Gov design system |

---

## 8. First technical move

1. On **`growagov`**: enable PostGIS (`extensions`), create schema `earthna`, org `earthna`, CityView roles.  
2. Add `/cityview` to Growa Gov with membership gate.  
3. Port V18 UI behind that gate.  
4. Freeze inventory schema; create empty `earthna.green_spaces`.  
5. Pilot AOI package into `earthna-packages` and open it in the viewer.

Do not grow the HTML monolith; do not spin a second Supabase project.

---

## 9. Success definition

- Earthna users authenticate on **growagov** / Growa Gov and reach CityView  
- RLS isolates `earthna.*` by org membership, role and access window  
- Research products versioned in `earthna` + Storage  
- 6-month access operable without a separate IdP/DB  
- SAT covers science + shared platform ops  

Until then, V18 remains the UX reference prototype.
