-- Nationwide NN vegetation polygons (from qatar_vegetation.geojson scan).
create table if not exists earthna.nn_vegetation (
  id bigserial primary key,
  class text not null,
  class_id smallint,
  score real,
  area_m2 real,
  geom geometry(Geometry, 4326) not null,
  source text not null default 'qatar_vegetation.geojson',
  created_at timestamptz not null default now()
);

create index if not exists nn_vegetation_geom_gix on earthna.nn_vegetation using gist (geom);
create index if not exists nn_vegetation_class_idx on earthna.nn_vegetation (class);
create index if not exists nn_vegetation_area_idx on earthna.nn_vegetation (area_m2);

alter table earthna.nn_vegetation enable row level security;

drop policy if exists nn_vegetation_select_readers on earthna.nn_vegetation;
create policy nn_vegetation_select_readers on earthna.nn_vegetation
  for select to authenticated
  using (private.has_earthna_role(array['cityview_reader','cityview_analyst','cityview_org_admin','cityview_admin']));

grant select on earthna.nn_vegetation to authenticated;
grant all on earthna.nn_vegetation to service_role;
grant usage, select on sequence earthna.nn_vegetation_id_seq to authenticated, service_role;

create or replace function earthna.nn_vegetation_in_bbox(
  west double precision,
  south double precision,
  east double precision,
  north double precision,
  max_features integer default 4000,
  min_area double precision default 25,
  max_area double precision default 2500
)
returns jsonb
language sql
stable
security invoker
set search_path = earthna, extensions, public
as $$
  with env as (
    select ST_MakeEnvelope(west, south, east, north, 4326) as g
  ),
  hits as (
    select
      v.id,
      v.class,
      v.class_id,
      v.score,
      v.area_m2,
      ST_AsGeoJSON(v.geom)::jsonb as geometry
    from earthna.nn_vegetation v, env
    where v.geom && env.g
      and ST_Intersects(v.geom, env.g)
      and v.area_m2 >= min_area
      and v.area_m2 <= max_area
      and v.class <> 'water'
    order by v.area_m2 asc
    limit greatest(1, least(coalesce(max_features, 4000), 8000))
  )
  select jsonb_build_object(
    'type', 'FeatureCollection',
    'features', coalesce(jsonb_agg(
      jsonb_build_object(
        'type', 'Feature',
        'id', id,
        'properties', jsonb_build_object(
          'class', class,
          'class_id', class_id,
          'score', score,
          'area_m2', area_m2
        ),
        'geometry', geometry
      )
    ), '[]'::jsonb)
  )
  from hits;
$$;

revoke all on function earthna.nn_vegetation_in_bbox(double precision, double precision, double precision, double precision, integer, double precision, double precision) from public;
grant execute on function earthna.nn_vegetation_in_bbox(double precision, double precision, double precision, double precision, integer, double precision, double precision) to authenticated, service_role;

create or replace function public.earthna_nn_vegetation_in_bbox(
  west double precision,
  south double precision,
  east double precision,
  north double precision,
  max_features integer default 4000,
  min_area double precision default 25,
  max_area double precision default 2500
)
returns jsonb
language sql
stable
security invoker
set search_path = public, earthna
as $$
  select earthna.nn_vegetation_in_bbox(west, south, east, north, max_features, min_area, max_area);
$$;

revoke all on function public.earthna_nn_vegetation_in_bbox(double precision, double precision, double precision, double precision, integer, double precision, double precision) from public;
revoke execute on function public.earthna_nn_vegetation_in_bbox(double precision, double precision, double precision, double precision, integer, double precision, double precision) from anon;
grant execute on function public.earthna_nn_vegetation_in_bbox(double precision, double precision, double precision, double precision, integer, double precision, double precision) to authenticated, service_role;

insert into earthna.layer_catalogue (
  organization_id, mode_id, group_name, name, tag, color, description, status, sort_order
)
select
  o.id,
  'nn_vegetation',
  'AI / ML layers',
  'NN vegetation (Qatar scan)',
  'DERIVED',
  '#00FF6A',
  'Plant-scale canopy polygons from the nationwide GPU/NN scan (qatar_vegetation.geojson). Water excluded; oversized blobs filtered.',
  'available',
  22
from public.organizations o
where o.slug = 'earthna'
  and not exists (
    select 1 from earthna.layer_catalogue c
    where c.organization_id = o.id and c.mode_id = 'nn_vegetation'
  );
