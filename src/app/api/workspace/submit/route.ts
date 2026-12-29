import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } }
);

async function getAuthenticatedUser(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const { data, error } = await supabase.auth.getUser(token);
      if (!error && data?.user) return data.user;
    }
  }

  try {
    const cookieStore = await cookies();
    for (const c of cookieStore.getAll()) {
      if (/^sb-.*-auth-token$/.test(c.name) && c.value) {
        const raw = c.value.startsWith("base64-")
          ? Buffer.from(c.value.slice(7), "base64").toString("utf8")
          : c.value;
        const parsed = JSON.parse(raw);
        const token = Array.isArray(parsed) ? parsed[0] : parsed?.access_token;
        if (typeof token === "string" && token) {
          const { data, error } = await supabase.auth.getUser(token);
          if (!error && data?.user) return data.user;
        }
      }
    }
  } catch {
    // Ignore malformed cookies
  }

  return null;
}

function isValidHttpUrl(value: string | null): boolean {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
    }

    const { gigId, previewUrl, sourceUrl } = await req.json();

    if (!gigId) {
      return NextResponse.json({ error: "Missing gigId" }, { status: 400 });
    }

    const cleanPreview = previewUrl?.trim() || null;
    const cleanSource = sourceUrl?.trim() || null;

    if (!cleanPreview && !cleanSource) {
      return NextResponse.json(
        { error: "Please provide at least a preview URL or source repository link." },
        { status: 400 }
      );
    }

    if (!isValidHttpUrl(cleanPreview) || !isValidHttpUrl(cleanSource)) {
      return NextResponse.json(
        { error: "Deliverable links must be valid http:// or https:// URLs." },
        { status: 400 }
      );
    }

    const { data: gig, error: fetchErr } = await supabase
      .from("gigs")
      .select("id, worker_id, status")
      .eq("id", gigId)
      .maybeSingle();

    if (fetchErr || !gig) {
      return NextResponse.json({ error: "Gig not found" }, { status: 404 });
    }

    if (!gig.worker_id || gig.worker_id !== user.id) {
      return NextResponse.json(
        { error: "Forbidden: You are not the assigned specialist for this task." },
        { status: 403 }
      );
    }

    if (gig.status !== "locked") {
      return NextResponse.json(
        { error: `Cannot submit deliverables. Current task status is '${gig.status}'.` },
        { status: 400 }
      );
    }

    const { data: updatedGig, error: updateErr } = await supabase
      .from("gigs")
      .update({
        status: "delivered",
        lifecycle_state: "delivered",
        delivered_at: new Date().toISOString(),
        preview_file_url: cleanPreview,
        source_file_url: cleanSource,
      })
      .eq("id", gigId)
      .eq("worker_id", user.id)
      .eq("status", "locked")
      .select("*")
      .single();

    if (updateErr || !updatedGig) {
      console.error("[Workspace Submit] Failed to update gig:", updateErr);
      return NextResponse.json(
        { error: updateErr?.message || "Failed to update gig status." },
        { status: 500 }
      );
    }

    await supabase
      .from("workers")
      .update({ capacity: 1 })
      .eq("worker_id", user.id);

    return NextResponse.json({
      success: true,
      message: "Work submitted successfully. Capacity restored to 1.",
      gig: updatedGig,
    });
  } catch (err: any) {
    console.error("[Workspace Submit] Exception:", err);
    return NextResponse.json({ error: err.message || "Internal Server Error" }, { status: 500 });
  }
}