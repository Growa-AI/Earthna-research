import { Workspace } from "@/components/cityview/Workspace";
import { getEarthnaAccess, loadWorkspaceData } from "@/lib/auth/access";

export default async function CityViewPage() {
  const [ctx, data] = await Promise.all([getEarthnaAccess(), loadWorkspaceData()]);

  return (
    <Workspace
      layers={data.layers}
      studyAreas={data.studyAreas}
      role={ctx.access.role}
    />
  );
}
