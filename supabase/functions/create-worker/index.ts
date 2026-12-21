import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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

    // Admin client untuk semua operasi (bypass RLS)
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 1. Ambil user ID dari JWT
    const jwt = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userErr } = await adminClient.auth.getUser(jwt);

    if (userErr || !user) {
      return jsonError("Token tidak valid.", 401);
    }

    // 2. Cek pemanggil adalah super_admin
    const { data: callerMember, error: callerErr } = await adminClient
      .from("farm_members")
      .select("farm_id, role")
      .eq("user_id", user.id)
      .single();

    if (callerErr || !callerMember) {
      return jsonError("Akun Anda tidak terdaftar di farm mana pun.", 403);
    }

    if (callerMember.role !== "super_admin") {
      return jsonError("Hanya Super Admin yang dapat menambah anggota.", 403);
    }

    // 3. Parse body
    const { full_name, email, password, role } = await req.json();

    if (!full_name?.trim()) return jsonError("Nama lengkap wajib diisi.", 400);
    if (!email?.trim()) return jsonError("Email wajib diisi.", 400);
    if (!password || password.length < 6) return jsonError("Password minimal 6 karakter.", 400);
    if (!["pekerja", "super_admin"].includes(role)) return jsonError("Role tidak valid.", 400);

    // 4. Buat user baru di auth.users
    const { data: newUser, error: createErr } = await adminClient.auth.admin.createUser({
      email: email.trim().toLowerCase(),
      password,
      email_confirm: true,
    });

    if (createErr) {
      return jsonError(createErr.message, 400);
    }

    // 5. Insert ke farm_members
    const { error: insertErr } = await adminClient.from("farm_members").insert({
      farm_id: callerMember.farm_id,
      user_id: newUser.user.id,
      full_name: full_name.trim(),
      role,
    });

    if (insertErr) {
      // Rollback: hapus user auth agar tidak orphan
      await adminClient.auth.admin.deleteUser(newUser.user.id);
      return jsonError(insertErr.message, 500);
    }

    return new Response(
      JSON.stringify({ success: true, user_id: newUser.user.id }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Terjadi kesalahan server.", 500);
  }
});

function jsonError(message: string, status: number) {
  return new Response(
    JSON.stringify({ success: false, error: message }),
    { status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
}
