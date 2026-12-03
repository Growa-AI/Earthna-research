# Growa CityView application

Usable Next.js product workspace for Earthna, backed by Supabase project **growagov**.

## Stack

- Next.js 15 App Router + TypeScript + Tailwind
- `@supabase/ssr` auth (magic link) against growagov
- Schema `earthna.*` + public API wrappers
- ArcGIS Maps SDK 4.34 (CDN) for the 3D CityView workspace

## Routes

| Path | Purpose |
|---|---|
| `/` | Marketing / entry |
| `/login` | Magic-link sign in |
| `/cityview` | 3D geospatial workspace (V18 UX) |
| `/dashboard` | Phase 1 KPI board |
| `/inventory` | Green-space search |
| `/data` | Import / export / CGIS links |
| `/reports` | Methodology & releases |
| `/admin` | Members + access window |
| `/settings` | Account & scene config |
| `/api/health` | Health probe |
| `/api/esri/token` | Authorized Esri key mint |
| `/api/inventory/search` | Inventory RPC |
| `/api/export` | Queue export job |

## Local run

```bash
cp .env.example .env.local
# fill NEXT_PUBLIC_SUPABASE_ANON_KEY (and optional SERVICE_ROLE / ESRI_API_KEY)
# for offline UI review:
# DEMO_MODE=true

npm install
npm run dev
```

Open http://localhost:3000

### Demo mode

`DEMO_MODE=true` bypasses membership checks with fixture catalogue data. Never enable in production.

### Real tenant access

1. User must exist in growagov Auth.
2. Membership in org slug `earthna` with a `cityview_*` role.
3. Active row in `earthna.access_windows`.

## Database

Migrations live in `supabase/migrations/` and have been applied to growagov:

- `earthna_cityview` — PostGIS, schema, RLS, seed catalogue/org/roles
- `earthna_public_api_wrappers` — public views/RPCs for PostgREST

## Prototype

The original V18 HTML is preserved at `prototype/Growa-CityView-V18.html`.
