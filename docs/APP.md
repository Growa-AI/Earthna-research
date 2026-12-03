# Growa CityView application

Usable Next.js product workspace for Earthna, backed by Supabase project **growagov**.

## Stack

- Next.js 15 App Router + TypeScript + Tailwind
- `@supabase/ssr` auth (email + password) against growagov
- Schema `earthna.*` + public API wrappers
- ArcGIS Maps SDK 4.34 (CDN) for the 3D CityView workspace

## Routes

| Path | Purpose |
|---|---|
| `/` | Marketing / entry |
| `/login` | Email + password sign in |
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

## Vercel environment variables

Create these in the Vercel project → **Settings → Environment Variables** (Production + Preview).

| Name | Required | Where to get it | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | **Yes** | Supabase → Project Settings → API → Project URL | For growagov: `https://qczaynvalytoqesfwdue.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Yes** | Supabase → API → `anon` **public** key (or publishable key) | Safe for browser; still protect with RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** (for exports/admin writes) | Supabase → API → `service_role` **secret** | **Server only.** Never `NEXT_PUBLIC_`. Needed for `/api/export` persistence + privileged writes |
| `NEXT_PUBLIC_APP_URL` | **Yes** | Your Vercel URL, e.g. `https://cityview.vercel.app` | Absolute links / Auth site URL |
| `NEXT_PUBLIC_APP_NAME` | No | — | Default `Growa CityView` |
| `ARCGIS_WEBSCENE_ID` | No | ArcGIS item id | Default already set: `789e93843c704ba3a1fa7a84d59bc5c7` |
| `ESRI_API_KEY` | No | [developers.arcgis.com](https://developers.arcgis.com/) → API keys | Only if private/quota-limited Esri content; public WebScene often works without it |
| `DEMO_MODE` | No | — | Must be `false` (or unset) in production |

**You do not create an Esri key unless you need it.** Same as the HTML prototype.

In Supabase Auth → **Providers**, keep **Email** enabled with password sign-in (disable magic-link-only if set). Add the Vercel domain under Auth → URL configuration if you still use `/auth/callback` for invites.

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
2. Membership in org slug `earthna` with a `cityview_*` role
   (`user_organization_members.role` ∈ `cityview_viewer|analyst|editor|org_admin`, `status = active`).
3. Active row in `earthna.access_windows`.

If you can sign in but see “not a member of the Earthna organization”, insert a membership row for your `auth.users.id` against org `earthna` (CityView roles must be allowed by `user_organization_members_role_check`).

## Database

Migrations live in `supabase/migrations/` and have been applied to growagov:

- `earthna_cityview` — PostGIS, schema, RLS, seed catalogue/org/roles
- `earthna_public_api_wrappers` — public views/RPCs for PostgREST

## Prototype

The original V18 HTML is preserved at `prototype/Growa-CityView-V18.html`.
