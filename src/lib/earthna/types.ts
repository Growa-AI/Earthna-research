export type CityViewRole =
  | "cityview_viewer"
  | "cityview_analyst"
  | "cityview_editor"
  | "cityview_org_admin"
  | string;

export type EarthnaAccess = {
  is_member: boolean;
  can_read: boolean;
  role: CityViewRole | null;
  is_platform_admin: boolean;
  organization_id: string | null;
  access_active: boolean;
};

export type LayerCatalogueRow = {
  id: string;
  organization_id: string;
  mode_id: string;
  group_name: string;
  name: string;
  tag: string;
  color: string;
  description: string;
  status: "available" | "preview" | "validated" | "unavailable" | string;
  sort_order: number;
};

export type StudyAreaRow = {
  id: string;
  code: string;
  name: string;
  kind: string;
  bbox_west: number | null;
  bbox_south: number | null;
  bbox_east: number | null;
  bbox_north: number | null;
  is_official: boolean;
  notes: string | null;
};

export type ProductReleaseRow = {
  id: string;
  code: string;
  title: string;
  version: string;
  status: string;
  methodology_ref: string | null;
  metadata: Record<string, unknown>;
  published_at: string | null;
};

export type AccessWindowRow = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  notes: string | null;
};

export type GreenSpaceListItem = {
  id: string;
  name: string | null;
  typology: string | null;
  area_m2: number | null;
  quality_flag: string;
  source_record_id: string | null;
};

export type ExportJobRow = {
  id: string;
  job_type: string;
  status: string;
  storage_path: string | null;
  error: string | null;
  created_at: string;
  completed_at: string | null;
};
