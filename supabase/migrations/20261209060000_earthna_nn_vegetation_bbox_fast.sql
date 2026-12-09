-- Fast bbox query: force GiST plan (no ORDER BY area), simplify geoms, raise timeout.
create or replace function earthna.nn_vegetation_in_bbox(
  west double precision,
  south double precision,
  east double precision,
  north double precision,
  max_features integer default 2000,
  min_area double precision default 25,
  max_area double precision default 2500
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = earthna, extensions, public
set statement_timeout = '12s'
as $$
declare
  env geometry;
  lim integer;
  result jsonb;
  dx double precision;
  dy double precision;
  cx double precision;
  cy double precision;
begin
  lim := greatest(1, least(coalesce(max_features, 2000), 3000));
  env := ST_SetSRID(ST_MakeEnvelope(west, south, east, north), 4326);
  dx := ST_XMax(env) - ST_XMin(env);
  dy := ST_YMax(env) - ST_YMin(env);
  if dx > 0.025 or dy > 0.025 then
    cx := (ST_XMin(env) + ST_XMax(env)) / 2.0;
    cy := (ST_YMin(env) + ST_YMax(env)) / 2.0;
    env := ST_SetSRID(
      ST_MakeEnvelope(cx - 0.0125, cy - 0.0125, cx + 0.0125, cy + 0.0125),
      4326
    );
  end if;

  select jsonb_build_object(
    'type', 'FeatureCollection',
    'features', coalesce(jsonb_agg(feat), '[]'::jsonb)
  )
  into result
  from (
    select jsonb_build_object(
      'type', 'Feature',
      'id', v.id,
      'properties', jsonb_build_object(
        'class', v.class,
        'class_id', v.class_id,
        'score', v.score,
        'area_m2', v.area_m2
      ),
      'geometry', ST_AsGeoJSON(
        ST_SimplifyPreserveTopology(v.geom, 0.00008)
      )::jsonb
    ) as feat
    from earthna.nn_vegetation v
    where v.geom && env
      and v.area_m2 >= min_area
      and v.area_m2 <= max_area
      and v.class is distinct from 'water'
    limit lim
  ) q;

  return coalesce(result, jsonb_build_object('type', 'FeatureCollection', 'features', '[]'::jsonb));
end;
$$;

create or replace function public.earthna_nn_vegetation_in_bbox(
  west double precision,
  south double precision,
  east double precision,
  north double precision,
  max_features integer default 2000,
  min_area double precision default 25,
  max_area double precision default 2500
)
returns jsonb
language sql
stable
security invoker
set search_path = public, earthna
set statement_timeout = '12s'
as $$
  select earthna.nn_vegetation_in_bbox(west, south, east, north, max_features, min_area, max_area);
$$;

analyze earthna.nn_vegetation;
