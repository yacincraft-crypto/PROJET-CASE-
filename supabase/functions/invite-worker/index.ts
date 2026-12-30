import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authHeader = req.headers.get("Authorization");
  if (!url || !anonKey || !serviceKey || !authHeader) return reply(500, { error: "Function configuration is incomplete" });
  try {
    const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    const actor = authData?.user;
    if (authError || !actor) return reply(401, { error: "Valid sign-in required" });
    const body = await req.json();
    const businessId = String(body.business_id || "");
    const action = String(body.action || "invite");
    if (!/^[0-9a-f-]{36}$/i.test(businessId)) return reply(400, { error: "Invalid business id" });
    const { data: membership, error: membershipError } = await userClient.from("business_memberships")
      .select("role,active").eq("business_id", businessId).eq("user_id", actor.id).eq("active", true).maybeSingle();
    if (membershipError || !membership || !["owner", "manager"].includes(membership.role)) {
      return reply(403, { error: "You cannot manage workers in this business" });
    }
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    if (action === "list") {
      const { data: rows, error: rowsError } = await admin.from("business_memberships")
        .select("id,user_id,role,active,created_at").eq("business_id", businessId).order("created_at");
      if (rowsError) throw rowsError;
      const workers = [];
      for (const row of rows || []) {
        const { data: account, error: accountError } = await admin.auth.admin.getUserById(row.user_id);
        if (accountError) throw accountError;
        workers.push({ id: row.id, user_id: row.user_id, email: account.user?.email || "", role: row.role, active: row.active, created_at: row.created_at });
      }
      return reply(200, { success: true, workers });
    }

    if (action === "set_active") {
      const membershipId = String(body.membership_id || "");
      if (typeof body.active !== "boolean") return reply(400, { error: "Active must be true or false" });
      const { data: target, error: targetError } = await userClient.from("business_memberships")
        .select("id,role").eq("id", membershipId).eq("business_id", businessId).maybeSingle();
      if (targetError || !target) return reply(404, { error: "Worker account not found" });
      if (target.role === "owner") return reply(403, { error: "The business owner account cannot be disabled here" });
      if (target.role === "manager" && membership.role !== "owner") return reply(403, { error: "Only the owner can manage a manager account" });
      const { error: updateError } = await userClient.from("business_memberships")
        .update({ active: body.active }).eq("id", membershipId).eq("business_id", businessId);
      if (updateError) throw updateError;
      return reply(200, { success: true, active: body.active });
    }

    if (action !== "invite") return reply(400, { error: "Invalid action" });
    const email = String(body.email || "").trim().toLowerCase();
    const role = String(body.role || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400, { error: "Valid email required" });
    if (!["manager", "cashier", "waiter", "kitchen"].includes(role)) return reply(400, { error: "Invalid worker role" });
    if (role === "manager" && membership.role !== "owner") return reply(403, { error: "Only the business owner can appoint a manager" });

    const { data: usersPage, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (listError) throw listError;
    let user = usersPage.users.find((u) => (u.email || "").toLowerCase() === email);
    let invitationSent = false;
    if (!user) {
      const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email);
      if (inviteError) throw inviteError;
      user = invited.user || undefined;
      invitationSent = Boolean(user);
    }
    if (!user) throw new Error("Auth did not return the invited user id");
    const { error: insertError } = await admin.from("business_memberships").upsert(
      { business_id: businessId, user_id: user.id, role, active: true },
      { onConflict: "business_id,user_id" }
    );
    if (insertError) throw insertError;
    return reply(200, { success: true, email, role, invitation_sent: invitationSent, message: invitationSent ? "Invitation sent" : "Existing account added to this business" });
  } catch (error) {
    return reply(400, { error: error instanceof Error ? error.message : "Worker account operation failed" });
  }
});