-- Root cause: SECURITY INVOKER + RLS evaluated has_earthna_role per row → statement timeout.
-- Fix: SECURITY DEFINER, one role check, GiST query with row_security off.

create or replace function earthna.nn_vegetation_in_bbox(
  west double precision,
  south double precision,
  east double precision,
  north double precision,
  max_features integer default 1200,
  min_area double precision default 25,
  max_area double precision default 2500
)
returns jsonb
language plpgsql
stable
security definer
set search_path = earthna, extensions, public, private
set row_security = off
set statement_timeout = '8s'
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
  if not private.has_earthna_role(array[
    'cityview_reader',
    'cityview_viewer',
    'cityview_analyst',
    'cityview_editor',
    'cityview_org_admin',
    'cityview_admin'
  ]) and not private.is_platform_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  lim := greatest(1, least(coalesce(max_features, 1200), 1500));
  env := ST_SetSRID(ST_MakeEnvelope(west, south, east, north), 4326);
  dx := ST_XMax(env) - ST_XMin(env);
  dy := ST_YMax(env) - ST_YMin(env);
  if dx > 0.02 or dy > 0.02 then
    cx := (ST_XMin(env) + ST_XMax(env)) / 2.0;
    cy := (ST_YMin(env) + ST_YMax(env)) / 2.0;
    env := ST_SetSRID(
      ST_MakeEnvelope(cx - 0.01, cy - 0.01, cx + 0.01, cy + 0.01),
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
        ST_Simplify(v.geom, 0.00012, true)
      )::jsonb
    ) as feat
    from earthna.nn_vegetation v
    where v.geom && env
      and v.area_m2 >= min_area
      and v.area_m2 <= max_area
      and v.class is distinct from 'water'
    limit lim
  ) q;

  return coalesce(
    result,
    jsonb_build_object('type', 'FeatureCollection', 'features', '[]'::jsonb)
  );
end;
$$;

revoke all on function earthna.nn_vegetation_in_bbox(double precision, double precision, double precision, double precision, integer, double precision, double precision) from public;
grant execute on function earthna.nn_vegetation_in_bbox(double precision, double precision, double precision, double precision, integer, double precision, double precision) to authenticated, service_role;

create or replace function public.earthna_nn_vegetation_in_bbox(
  west double precision,
  south double precision,
  east double precision,
  north double precision,
  max_features integer default 1200,
  min_area double precision default 25,
  max_area double precision default 2500
)
returns jsonb
language sql
stable
security definer
set search_path = public, earthna
set row_security = off
set statement_timeout = '8s'
as $$
  select earthna.nn_vegetation_in_bbox(west, south, east, north, max_features, min_area, max_area);
$$;

revoke all on function public.earthna_nn_vegetation_in_bbox(double precision, double precision, double precision, double precision, integer, double precision, double precision) from public;
revoke execute on function public.earthna_nn_vegetation_in_bbox(double precision, double precision, double precision, double precision, integer, double precision, double precision) from anon;
grant execute on function public.earthna_nn_vegetation_in_bbox(double precision, double precision, double precision, double precision, integer, double precision, double precision) to authenticated, service_role;
