import { NextResponse } from "next/server";
import { requireEarthnaReader, isDemoMode } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const gate = await requireEarthnaReader();
  if (!gate.ok) {
    return NextResponse.json({ error: gate.reason }, { status: gate.reason === "unauthenticated" ? 401 : 403 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q");
  const typology = searchParams.get("typology");

  if (isDemoMode()) {
    return NextResponse.json({
      items: [],
      note: "Demo mode has no persisted inventory rows yet.",
    });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("earthna_search_green_spaces", {
    q,
    typology_filter: typology,
    page_size: 40,
    page_offset: 0,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ items: data ?? [] });
}
