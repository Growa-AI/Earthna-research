import { NextResponse } from "next/server";
import { requireEarthnaReader } from "@/lib/auth/access";

/** Returns a server-held Esri API key to authorized CityView sessions only. */
export async function GET() {
  const gate = await requireEarthnaReader();
  if (!gate.ok) {
    return NextResponse.json({ error: gate.reason }, { status: gate.reason === "unauthenticated" ? 401 : 403 });
  }

  const key = process.env.ESRI_API_KEY;
  if (!key) {
    return NextResponse.json({ token: null, note: "ESRI_API_KEY not configured" });
  }

  return NextResponse.json({
    token: key,
    webSceneId: process.env.ARCGIS_WEBSCENE_ID || "789e93843c704ba3a1fa7a84d59bc5c7",
  });
}
