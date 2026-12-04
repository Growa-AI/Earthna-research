export const CITYVIEW_ROLES = [
  { id: "cityview_viewer", label: "Viewer", blurb: "Read layers and dashboards" },
  { id: "cityview_analyst", label: "Analyst", blurb: "Exports and QA imports" },
  { id: "cityview_editor", label: "Editor", blurb: "Publish product releases" },
  { id: "cityview_org_admin", label: "Org admin", blurb: "Manage members and access" },
] as const;

export type CityViewGrantRole = (typeof CITYVIEW_ROLES)[number]["id"];

export type RegisteredAccount = {
  user_id: string;
  email: string | null;
  full_name: string | null;
  account_status: string | null;
  created_at: string | null;
  membership_id: string | null;
  role: string | null;
  membership_status: string | null;
  joined_at: string | null;
};

export function isCityViewGrantRole(v: string): v is CityViewGrantRole {
  return CITYVIEW_ROLES.some((r) => r.id === v);
}
