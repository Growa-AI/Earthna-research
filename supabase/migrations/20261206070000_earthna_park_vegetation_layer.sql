-- Catalogue entry: vegetation represented inside park boundaries.
insert into earthna.layer_catalogue (
  organization_id, mode_id, group_name, name, tag, color, description, status, sort_order
)
select
  o.id,
  'gov_park_veg',
  'Official Qatar GIS',
  'Vegetation inside parks',
  'CGIS',
  '#2f7a3e',
  'Park boundaries plus mapped vegetation / landscape patches that intersect parks, with NDVI underlay for living green cover.',
  'available',
  21
from public.organizations o
where o.slug = 'earthna'
  and not exists (
    select 1 from earthna.layer_catalogue c
    where c.organization_id = o.id and c.mode_id = 'gov_park_veg'
  );

update earthna.layer_catalogue set sort_order = 22 where mode_id = 'gov_parks';
update earthna.layer_catalogue set sort_order = 23 where mode_id = 'gov_vegetation';
update earthna.layer_catalogue set sort_order = 24 where mode_id = 'gov_farms';
