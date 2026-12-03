import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "growa-cityview",
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? null,
    demoMode: process.env.DEMO_MODE === "true",
    esriKey: Boolean(process.env.ESRI_API_KEY),
    time: new Date().toISOString(),
  });
}
