import type {
  AccessWindowRow,
  EarthnaAccess,
  LayerCatalogueRow,
  ProductReleaseRow,
  StudyAreaRow,
} from "./types";

export const DEMO_ACCESS: EarthnaAccess = {
  is_member: true,
  can_read: true,
  role: "cityview_analyst",
  is_platform_admin: false,
  organization_id: "00000000-0000-4000-8000-000000000001",
  access_active: true,
};

export const DEMO_LAYERS: LayerCatalogueRow[] = [
  {
    id: "1",
    organization_id: DEMO_ACCESS.organization_id!,
    mode_id: "city",
    group_name: "3D city",
    name: "Original 3D city",
    tag: "CITY",
    color: "#111E13",
    description: "Esri WebScene with persistent building edges",
    status: "available",
    sort_order: 10,
  },
  {
    id: "2",
    organization_id: DEMO_ACCESS.organization_id!,
    mode_id: "gov_green",
    group_name: "Official Qatar GIS",
    name: "Combined official green inventory",
    tag: "CGIS",
    color: "#3d9959",
    description: "Parks, vegetation and mangrove CGIS layers",
    status: "available",
    sort_order: 20,
  },
  {
    id: "3",
    organization_id: DEMO_ACCESS.organization_id!,
    mode_id: "ndvi",
    group_name: "Satellite observation",
    name: "NDVI",
    tag: "LIVE",
    color: "#55b84a",
    description: "Vegetation vigor preview",
    status: "preview",
    sort_order: 32,
  },
  {
    id: "4",
    organization_id: DEMO_ACCESS.organization_id!,
    mode_id: "heat",
    group_name: "Thermal intelligence",
    name: "Land surface temperature",
    tag: "DERIVED",
    color: "#ff5a36",
    description: "Landsat LST preview °C",
    status: "preview",
    sort_order: 40,
  },
  {
    id: "5",
    organization_id: DEMO_ACCESS.organization_id!,
    mode_id: "inventory",
    group_name: "Research products",
    name: "Green-space typology",
    tag: "PRODUCT",
    color: "#6C8952",
    description: "Validated typology when published",
    status: "preview",
    sort_order: 50,
  },
];

export const DEMO_STUDY_AREAS: StudyAreaRow[] = [
  {
    id: "a1",
    code: "qatar",
    name: "State of Qatar",
    kind: "national",
    bbox_west: 50.64,
    bbox_south: 24.35,
    bbox_east: 52.55,
    bbox_north: 26.65,
    is_official: false,
    notes: "National request envelope",
  },
  {
    id: "a2",
    code: "doha",
    name: "Doha metropolitan (preliminary)",
    kind: "metro",
    bbox_west: 51.35,
    bbox_south: 25.12,
    bbox_east: 51.68,
    bbox_north: 25.5,
    is_official: false,
    notes: "Replace with official AOI",
  },
];

export const DEMO_RELEASES: ProductReleaseRow[] = [
  {
    id: "r1",
    code: "phase1-shell",
    title: "CityView Phase 1 platform shell",
    version: "0.1.0",
    status: "preview",
    methodology_ref: "docs/PRODUCTIZATION.md",
    metadata: { note: "Demo fixture" },
    published_at: null,
  },
];

export const DEMO_WINDOW: AccessWindowRow = {
  id: "w1",
  starts_at: new Date(Date.now() - 86400000).toISOString(),
  ends_at: new Date(Date.now() + 200 * 86400000).toISOString(),
  status: "active",
  notes: "Demo access window",
};
