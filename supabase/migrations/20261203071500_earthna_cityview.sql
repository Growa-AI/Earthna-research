-- Earthna CityView schema on growagov
-- Isolates research data; reuses public tenancy (organizations, members, roles, audit).

create extension if not exists postgis with schema extensions;

create schema if not exists earthna;
create schema if not exists private;

grant usage on schema earthna to authenticated, service_role;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Helpers (private)
-- ---------------------------------------------------------------------------

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins pa
    where pa.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_platform_admin() from public;
grant execute on function private.is_platform_admin() to authenticated, service_role;

create or replace function private.earthna_org_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.organizations where slug = 'earthna' limit 1;
$$;

revoke all on function private.earthna_org_id() from public;
grant execute on function private.earthna_org_id() to authenticated, service_role;

create or replace function private.is_earthna_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select private.is_platform_admin()
    or exists (
      select 1
      from public.user_organization_members m
      where m.user_id = (select auth.uid())
        and m.organization_id = private.earthna_org_id()
        and coalesce(m.status, 'active') in ('active', 'joined', 'accepted')
    );
$$;

revoke all on function private.is_earthna_member() from public;
grant execute on function private.is_earthna_member() to authenticated, service_role;

create or replace function private.earthna_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.role
  from public.user_organization_members m
  where m.user_id = (select auth.uid())
    and m.organization_id = private.earthna_org_id()
    and coalesce(m.status, 'active') in ('active', 'joined', 'accepted')
  order by m.created_at desc
  limit 1;
$$;

revoke all on function private.earthna_role() from public;
grant execute on function private.earthna_role() to authenticated, service_role;

create or replace function private.has_earthna_role(allowed text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select private.is_platform_admin()
    or private.earthna_role() = any (allowed);
$$;

revoke all on function private.has_earthna_role(text[]) from public;
grant execute on function private.has_earthna_role(text[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Seed org + CityView roles (idempotent)
-- ---------------------------------------------------------------------------

insert into public.organizations (name, slug, description, type, organization_type, is_active, tier)
select
  'Earthna',
  'earthna',
  'Earthna Centre for a Sustainable Future — Urban Green Spaces CityView tenant',
  'public',
  'public',
  true,
  1
where not exists (select 1 from public.organizations where slug = 'earthna');

insert into public.role_definitions (role_key, display_name, description, domain, is_org_admin, is_approver, legacy_aliases)
values
  ('cityview_viewer', 'CityView viewer', 'Read published CityView layers and dashboards', 'cityview', false, false, '[]'::jsonb),
  ('cityview_analyst', 'CityView analyst', 'Viewer plus exports and QA imports', 'cityview', false, false, '[]'::jsonb),
  ('cityview_editor', 'CityView editor', 'Publish product releases and manage catalogue', 'cityview', false, true, '[]'::jsonb),
  ('cityview_org_admin', 'CityView organization admin', 'Invites, access window, member roles', 'cityview', true, true, '[]'::jsonb)
on conflict (role_key) do update set
  display_name = excluded.display_name,
  description = excluded.description,
  domain = excluded.domain,
  is_org_admin = excluded.is_org_admin,
  is_approver = excluded.is_approver;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists earthna.access_windows (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'paused', 'expired', 'scheduled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint access_windows_range check (ends_at > starts_at)
);

create index if not exists access_windows_org_idx on earthna.access_windows (organization_id, status);

create table if not exists earthna.study_areas (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  name text not null,
  kind text not null check (kind in ('national', 'metro', 'district', 'pilot')),
  geom extensions.geometry(MultiPolygon, 4326),
  bbox_west double precision,
  bbox_south double precision,
  bbox_east double precision,
  bbox_north double precision,
  is_official boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  unique (organization_id, code)
);

create index if not exists study_areas_geom_gix on earthna.study_areas using gist (geom);

create table if not exists earthna.layer_catalogue (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  mode_id text not null,
  group_name text not null,
  name text not null,
  tag text not null check (tag in ('CGIS', 'LIVE', 'DERIVED', 'IMPORT', 'CITY', 'PRODUCT')),
  color text not null default '#2e7951',
  description text not null default '',
  status text not null default 'available' check (status in ('available', 'preview', 'validated', 'unavailable')),
  sort_order int not null default 100,
  created_at timestamptz not null default now(),
  unique (organization_id, mode_id)
);

create table if not exists earthna.product_releases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  title text not null,
  version text not null,
  status text not null default 'preview' check (status in ('preview', 'validated', 'archived')),
  methodology_ref text,
  storage_path text,
  metadata jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id, code, version)
);

create table if not exists earthna.green_spaces (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  study_area_id uuid references earthna.study_areas(id) on delete set null,
  source_name text,
  source_record_id text,
  name text,
  typology text check (typology in ('linear_connector', 'wide_green_axis', 'networked_green', 'unclassified') or typology is null),
  geom extensions.geometry(MultiPolygon, 4326) not null,
  area_m2 double precision,
  quality_flag text not null default 'unvalidated',
  release_id uuid references earthna.product_releases(id) on delete set null,
  attrs jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists green_spaces_geom_gix on earthna.green_spaces using gist (geom);
create index if not exists green_spaces_org_typology_idx on earthna.green_spaces (organization_id, typology);

create table if not exists earthna.green_space_attributes (
  green_space_id uuid primary key references earthna.green_spaces(id) on delete cascade,
  vegetation_type text,
  canopy_pct double precision,
  water_signature text,
  biomass_proxy double precision,
  cooling_delta_c double precision,
  dpc_pct double precision,
  historic_change text,
  mesh_index double precision,
  patch_density double precision,
  updated_at timestamptz not null default now()
);

create table if not exists earthna.district_stats (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  district_code text not null,
  district_name text not null,
  year int,
  season text,
  green_fraction double precision,
  mean_ndvi double precision,
  mean_lst_c double precision,
  cooling_delta_c double precision,
  metadata jsonb not null default '{}'::jsonb,
  unique (organization_id, district_code, year, season)
);

create table if not exists earthna.uhi_products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  release_id uuid references earthna.product_releases(id) on delete set null,
  product_type text not null check (product_type in ('lst_stack', 'gi_star', 'utfvi', 'cooling_top200', 'district_cooling')),
  year int,
  season text,
  resolution_m double precision,
  storage_path text,
  status text not null default 'preview',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists earthna.connectivity_metrics (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  release_id uuid references earthna.product_releases(id) on delete set null,
  green_space_id uuid references earthna.green_spaces(id) on delete cascade,
  dpc_pct double precision,
  mesh_index double precision,
  patch_density double precision,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists earthna.building_context (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  scene_layer_url text,
  field_heat text,
  field_ndvi text,
  field_ndmi text,
  field_hotspot text,
  field_utfvi text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists earthna.export_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  requested_by uuid references auth.users(id) on delete set null,
  job_type text not null check (job_type in ('geojson', 'geopackage', 'cog', 'report_bundle', 'metadata_json')),
  status text not null default 'queued' check (status in ('queued', 'running', 'ready', 'failed', 'expired')),
  filter jsonb not null default '{}'::jsonb,
  storage_path text,
  error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists export_jobs_org_created_idx on earthna.export_jobs (organization_id, created_at desc);

create or replace function private.earthna_access_active()
returns boolean
language sql
stable
security definer
set search_path = public, earthna
as $$
  select private.is_platform_admin()
    or exists (
      select 1
      from earthna.access_windows w
      where w.organization_id = private.earthna_org_id()
        and w.status = 'active'
        and w.starts_at <= now()
        and w.ends_at >= now()
    );
$$;

revoke all on function private.earthna_access_active() from public;
grant execute on function private.earthna_access_active() to authenticated, service_role;

create or replace function private.can_read_earthna()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select private.is_earthna_member() and private.earthna_access_active();
$$;

revoke all on function private.can_read_earthna() from public;
grant execute on function private.can_read_earthna() to authenticated, service_role;


-- ---------------------------------------------------------------------------
-- Seed catalogue + access window + study areas
-- ---------------------------------------------------------------------------

insert into earthna.access_windows (organization_id, starts_at, ends_at, status, notes)
select o.id, now() - interval '1 day', now() + interval '200 days', 'active',
  'Initial CityView access window (adjust for SOW: 6 months after final report)'
from public.organizations o
where o.slug = 'earthna'
  and not exists (
    select 1 from earthna.access_windows w where w.organization_id = o.id and w.status = 'active'
  );

insert into earthna.study_areas (organization_id, code, name, kind, bbox_west, bbox_south, bbox_east, bbox_north, is_official, notes)
select o.id, v.code, v.name, v.kind, v.w, v.s, v.e, v.n, false, v.notes
from public.organizations o
cross join (values
  ('qatar', 'State of Qatar', 'national', 50.64, 24.35, 52.55, 26.65, 'National request envelope; official AOI pending'),
  ('doha', 'Doha metropolitan (preliminary)', 'metro', 51.35, 25.12, 51.68, 25.50, 'Preliminary rectangle from V18 — replace with official AOI'),
  ('westbay', 'West Bay pilot', 'pilot', 51.52, 25.30, 51.55, 25.33, 'Pilot AOI for first EO package')
) as v(code, name, kind, w, s, e, n, notes)
where o.slug = 'earthna'
on conflict (organization_id, code) do nothing;

insert into earthna.layer_catalogue (organization_id, mode_id, group_name, name, tag, color, description, status, sort_order)
select o.id, v.mode_id, v.group_name, v.name, v.tag, v.color, v.description, v.status, v.sort_order
from public.organizations o
cross join (values
  ('city', '3D city', 'Original 3D city', 'CITY', '#111E13', 'Esri WebScene with persistent building edges', 'available', 10),
  ('gov_green', 'Official Qatar GIS', 'Combined official green inventory', 'CGIS', '#3d9959', 'Parks, vegetation and mangrove CGIS layers', 'available', 20),
  ('gov_parks', 'Official Qatar GIS', 'Mapped parks', 'CGIS', '#4caf50', 'Official park polygons', 'available', 21),
  ('gov_vegetation', 'Official Qatar GIS', 'Mapped vegetation', 'CGIS', '#7cb342', 'Mapped vegetation classes', 'available', 22),
  ('gov_farms', 'Official Qatar GIS', 'Farms and nurseries', 'CGIS', '#8d6e63', 'Agricultural land-use parcels', 'available', 23),
  ('landcover', 'Satellite observation', 'Land cover', 'LIVE', '#1a5bab', 'Sentinel-2 10 m land cover preview', 'preview', 30),
  ('green', 'Satellite observation', 'Green vegetation screening', 'LIVE', '#3d9959', 'Trees, crops, flooded vegetation screening', 'preview', 31),
  ('ndvi', 'Satellite observation', 'NDVI', 'LIVE', '#55b84a', 'Vegetation vigor preview', 'preview', 32),
  ('ndmi', 'Satellite observation', 'NDMI / moisture', 'LIVE', '#4094a2', 'Spectral moisture proxy', 'preview', 33),
  ('heat', 'Thermal intelligence', 'Land surface temperature', 'DERIVED', '#ff5a36', 'Landsat LST preview °C', 'preview', 40),
  ('hotspot', 'Thermal intelligence', 'Local Gi* hotspots', 'DERIVED', '#bd5d4b', 'Exploratory Getis-Ord Gi*', 'preview', 41),
  ('utfvi', 'Thermal intelligence', 'UTFVI', 'DERIVED', '#8b0000', 'Urban thermal field variance index', 'preview', 42),
  ('inventory', 'Research products', 'Green-space typology', 'PRODUCT', '#6C8952', 'Validated typology when published', 'preview', 50),
  ('canopy', 'Research products', 'Canopy cover', 'PRODUCT', '#147a3e', 'Per-polygon canopy %', 'preview', 51),
  ('cooling', 'Research products', 'Cooling delta', 'PRODUCT', '#1f6de0', 'Per-polygon cooling delta °C', 'preview', 52),
  ('connectivity', 'Research products', 'Ecological connectivity', 'PRODUCT', '#173c85', 'dPC and fragmentation metrics', 'preview', 53)
) as v(mode_id, group_name, name, tag, color, description, status, sort_order)
where o.slug = 'earthna'
on conflict (organization_id, mode_id) do nothing;

insert into earthna.product_releases (organization_id, code, title, version, status, methodology_ref, metadata)
select o.id, 'phase1-shell', 'CityView Phase 1 platform shell', '0.1.0', 'preview',
  'docs/PRODUCTIZATION.md',
  jsonb_build_object('note', 'Scaffold release — science products pending EO workers')
from public.organizations o
where o.slug = 'earthna'
on conflict (organization_id, code, version) do nothing;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table earthna.access_windows enable row level security;
alter table earthna.study_areas enable row level security;
alter table earthna.layer_catalogue enable row level security;
alter table earthna.product_releases enable row level security;
alter table earthna.green_spaces enable row level security;
alter table earthna.green_space_attributes enable row level security;
alter table earthna.district_stats enable row level security;
alter table earthna.uhi_products enable row level security;
alter table earthna.connectivity_metrics enable row level security;
alter table earthna.building_context enable row level security;
alter table earthna.export_jobs enable row level security;

-- Read policies
create policy earthna_access_windows_select on earthna.access_windows for select to authenticated
  using (private.is_earthna_member());
create policy earthna_study_areas_select on earthna.study_areas for select to authenticated
  using (private.can_read_earthna());
create policy earthna_layer_catalogue_select on earthna.layer_catalogue for select to authenticated
  using (private.can_read_earthna());
create policy earthna_product_releases_select on earthna.product_releases for select to authenticated
  using (private.can_read_earthna());
create policy earthna_green_spaces_select on earthna.green_spaces for select to authenticated
  using (private.can_read_earthna());
create policy earthna_green_space_attributes_select on earthna.green_space_attributes for select to authenticated
  using (private.can_read_earthna());
create policy earthna_district_stats_select on earthna.district_stats for select to authenticated
  using (private.can_read_earthna());
create policy earthna_uhi_products_select on earthna.uhi_products for select to authenticated
  using (private.can_read_earthna());
create policy earthna_connectivity_metrics_select on earthna.connectivity_metrics for select to authenticated
  using (private.can_read_earthna());
create policy earthna_building_context_select on earthna.building_context for select to authenticated
  using (private.can_read_earthna());
create policy earthna_export_jobs_select on earthna.export_jobs for select to authenticated
  using (
    private.can_read_earthna()
    and (
      requested_by = (select auth.uid())
      or private.has_earthna_role(array['cityview_analyst','cityview_editor','cityview_org_admin'])
    )
  );

-- Write policies (editors / admins)
create policy earthna_access_windows_write on earthna.access_windows for all to authenticated
  using (private.has_earthna_role(array['cityview_org_admin']))
  with check (private.has_earthna_role(array['cityview_org_admin']));

create policy earthna_catalogue_write on earthna.layer_catalogue for all to authenticated
  using (private.has_earthna_role(array['cityview_editor','cityview_org_admin']))
  with check (private.has_earthna_role(array['cityview_editor','cityview_org_admin']));

create policy earthna_releases_write on earthna.product_releases for all to authenticated
  using (private.has_earthna_role(array['cityview_editor','cityview_org_admin']))
  with check (private.has_earthna_role(array['cityview_editor','cityview_org_admin']));

create policy earthna_green_spaces_write on earthna.green_spaces for all to authenticated
  using (private.has_earthna_role(array['cityview_analyst','cityview_editor','cityview_org_admin']))
  with check (private.has_earthna_role(array['cityview_analyst','cityview_editor','cityview_org_admin']));

create policy earthna_green_attrs_write on earthna.green_space_attributes for all to authenticated
  using (private.has_earthna_role(array['cityview_analyst','cityview_editor','cityview_org_admin']))
  with check (private.has_earthna_role(array['cityview_analyst','cityview_editor','cityview_org_admin']));

create policy earthna_export_jobs_insert on earthna.export_jobs for insert to authenticated
  with check (
    private.can_read_earthna()
    and private.has_earthna_role(array['cityview_analyst','cityview_editor','cityview_org_admin'])
    and requested_by = (select auth.uid())
  );

create policy earthna_export_jobs_update on earthna.export_jobs for update to authenticated
  using (private.has_earthna_role(array['cityview_editor','cityview_org_admin']))
  with check (private.has_earthna_role(array['cityview_editor','cityview_org_admin']));

-- Grants
grant select on all tables in schema earthna to authenticated;
grant insert, update, delete on all tables in schema earthna to authenticated;
grant all on all tables in schema earthna to service_role;
grant usage, select on all sequences in schema earthna to authenticated, service_role;

-- Inventory search RPC
create or replace function earthna.search_green_spaces(
  q text default null,
  typology_filter text default null,
  page_size int default 40,
  page_offset int default 0
)
returns table (
  id uuid,
  name text,
  typology text,
  area_m2 double precision,
  quality_flag text,
  source_record_id text
)
language sql
stable
security invoker
set search_path = earthna, public
as $$
  select g.id, g.name, g.typology, g.area_m2, g.quality_flag, g.source_record_id
  from earthna.green_spaces g
  where private.can_read_earthna()
    and (typology_filter is null or g.typology = typology_filter)
    and (
      q is null or q = '' or
      g.name ilike '%' || q || '%' or
      g.source_record_id ilike '%' || q || '%'
    )
  order by coalesce(g.name, g.source_record_id, g.id::text)
  limit greatest(1, least(page_size, 100))
  offset greatest(0, page_offset);
$$;

revoke all on function earthna.search_green_spaces(text, text, int, int) from public;
grant execute on function earthna.search_green_spaces(text, text, int, int) to authenticated, service_role;

create or replace function earthna.my_access()
returns jsonb
language sql
stable
security invoker
set search_path = public, earthna
as $$
  select jsonb_build_object(
    'is_member', private.is_earthna_member(),
    'can_read', private.can_read_earthna(),
    'role', private.earthna_role(),
    'is_platform_admin', private.is_platform_admin(),
    'organization_id', private.earthna_org_id(),
    'access_active', private.earthna_access_active()
  );
$$;

revoke all on function earthna.my_access() from public;
grant execute on function earthna.my_access() to authenticated, service_role;


create extension if not exists pg_trgm with schema extensions;
create index if not exists green_spaces_name_trgm on earthna.green_spaces using gin (name extensions.gin_trgm_ops);
