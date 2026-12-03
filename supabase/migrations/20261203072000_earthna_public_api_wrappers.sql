-- Public wrappers so PostgREST can reach earthna without dashboard schema expose.
-- Applied on growagov; kept in repo for reproducibility.

create or replace function public.earthna_my_access()
returns jsonb
language sql
stable
security invoker
set search_path = public, earthna
as $$
  select earthna.my_access();
$$;

revoke all on function public.earthna_my_access() from public;
grant execute on function public.earthna_my_access() to authenticated, service_role;

create or replace function public.earthna_search_green_spaces(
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
set search_path = public, earthna
as $$
  select * from earthna.search_green_spaces(q, typology_filter, page_size, page_offset);
$$;

revoke all on function public.earthna_search_green_spaces(text, text, int, int) from public;
grant execute on function public.earthna_search_green_spaces(text, text, int, int) to authenticated, service_role;

create or replace view public.earthna_layer_catalogue
with (security_invoker = true) as
select * from earthna.layer_catalogue;

create or replace view public.earthna_study_areas
with (security_invoker = true) as
select id, organization_id, code, name, kind, bbox_west, bbox_south, bbox_east, bbox_north, is_official, notes, created_at
from earthna.study_areas;

create or replace view public.earthna_product_releases
with (security_invoker = true) as
select * from earthna.product_releases;

create or replace view public.earthna_access_windows
with (security_invoker = true) as
select * from earthna.access_windows;

create or replace view public.earthna_district_stats
with (security_invoker = true) as
select * from earthna.district_stats;

create or replace view public.earthna_export_jobs
with (security_invoker = true) as
select * from earthna.export_jobs;

create or replace view public.earthna_green_spaces
with (security_invoker = true) as
select id, organization_id, study_area_id, source_name, source_record_id, name, typology,
       extensions.st_asgeojson(geom)::jsonb as geojson, area_m2, quality_flag, release_id, attrs, created_at, updated_at
from earthna.green_spaces;

grant select on public.earthna_layer_catalogue to authenticated, service_role;
grant select on public.earthna_study_areas to authenticated, service_role;
grant select on public.earthna_product_releases to authenticated, service_role;
grant select on public.earthna_access_windows to authenticated, service_role;
grant select on public.earthna_district_stats to authenticated, service_role;
grant select on public.earthna_export_jobs to authenticated, service_role;
grant select on public.earthna_green_spaces to authenticated, service_role;
