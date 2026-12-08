-- Clarify vegetation layer: polygons + individual plants + satellite gaps.
update earthna.layer_catalogue
set
  name = 'Mapped vegetation + individual plants',
  color = '#00FF6A',
  description = 'CGIS vegetation polygons (by type) plus OSM individual tree points. Satellite green screening fills living cover that CGIS does not map. CGIS has no official plant-point inventory.',
  sort_order = 22
where mode_id = 'gov_vegetation';

update earthna.layer_catalogue set sort_order = 23 where mode_id = 'gov_parks';
update earthna.layer_catalogue set sort_order = 24 where mode_id = 'gov_farms';
