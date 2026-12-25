import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PIHPS_GRID_URL =
  "https://www.bi.go.id/hargapangan/WebSite/TabelHarga/GetGridDataKomoditas";
const EGG_COMMODITY_ID = "com_10";
const EGG_SOURCE = "PIHPS Bank Indonesia";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonError("Unauthorized", 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const jwt = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userErr } = await adminClient.auth.getUser(jwt);
    if (userErr || !user) {
      return jsonError("Token tidak valid.", 401);
    }

    let body: { farm_id?: string } = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    const farmId = String(body.farm_id ?? "").trim();
    if (!farmId) {
      return jsonError("farm_id wajib diisi.", 400);
    }

    const { data: membership, error: memberErr } = await adminClient
      .from("farm_members")
      .select("role")
      .eq("farm_id", farmId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (memberErr || !membership || membership.role !== "super_admin") {
      return jsonError("Hanya Super Admin yang dapat mengambil harga resmi.", 403);
    }

    const { startDate, endDate } = recentDateRange(10);
    const params = new URLSearchParams({
      price_type_id: "1",
      comcat_id: EGG_COMMODITY_ID,
      province_id: "0",
      showKota: "false",
      showPasar: "false",
      tipe_laporan: "1",
      start_date: startDate,
      end_date: endDate,
    });
    const sourceUrl = `${PIHPS_GRID_URL}?${params.toString()}`;

    const response = await fetch(sourceUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        Accept: "application/json, text/javascript, */*; q=0.01",
        "X-Requested-With": "XMLHttpRequest",
        Referer: "https://www.bi.go.id/hargapangan/TabelHarga/PasarTradisionalKomoditas",
      },
    });

    if (!response.ok) {
      return jsonError(`PIHPS mengembalikan status ${response.status}.`, 502);
    }

    const payload = await response.json();
    const rows = Array.isArray(payload?.data) ? payload.data : [];
    const nationalRows = rows.filter(
      (row: Record<string, unknown>) =>
        Number(row?.level) === 0 || String(row?.name ?? "").toLowerCase().includes("semua provinsi")
    );

    let latest: { dateIso: string; dateMs: number; price: number } | null = null;
    for (const row of nationalRows) {
      for (const [key, value] of Object.entries(row as Record<string, unknown>)) {
        const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(key);
        if (!match || value === null || value === undefined) continue;

        const price = parsePrice(value);
        if (!price || price <= 0) continue;

        const dateIso = `${match[3]}-${match[2]}-${match[1]}`;
        const dateMs = Date.parse(`${dateIso}T00:00:00Z`);
        if (Number.isNaN(dateMs)) continue;
        if (!latest || dateMs > latest.dateMs) {
          latest = { dateIso, dateMs, price };
        }
      }
    }

    if (!latest) {
      return jsonError("Harga telur terbaru dari PIHPS tidak ditemukan.", 502);
    }

    return new Response(
      JSON.stringify({
        success: true,
        price_per_kg: latest.price,
        price_date: latest.dateIso,
        source: EGG_SOURCE,
        source_url: "https://www.bi.go.id/hargapangan/",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Terjadi kesalahan server.", 500);
  }
});

function parsePrice(value: unknown): number {
  const digits = String(value ?? "").replace(/[^\d]/g, "");
  if (!digits) return 0;
  return Number(digits);
}

function recentDateRange(daysBack: number) {
  const endDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [year, month, day] = endDate.split("-").map(Number);
  const startDate = new Date(Date.UTC(year, month - 1, day - daysBack))
    .toISOString()
    .slice(0, 10);
  return { startDate, endDate };
}

function jsonError(message: string, status: number) {
  return new Response(
    JSON.stringify({ success: false, error: message }),
    { status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
}
