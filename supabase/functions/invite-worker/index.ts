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
    const email = String(body.email || "").trim().toLowerCase();
    const role = String(body.role || "");
    if (!/^[0-9a-f-]{36}$/i.test(businessId)) return reply(400, { error: "Invalid business id" });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400, { error: "Valid email required" });
    if (!["manager", "cashier", "waiter", "kitchen"].includes(role)) return reply(400, { error: "Invalid worker role" });
    const { data: membership, error: membershipError } = await userClient.from("business_memberships").select("role,active").eq("business_id", businessId).eq("user_id", actor.id).eq("active", true).maybeSingle();
    if (membershipError || !membership || !["owner", "manager"].includes(membership.role)) return reply(403, { error: "You cannot invite workers to this business" });
    if (role === "manager" && membership.role !== "owner") return reply(403, { error: "Only the business owner can appoint a manager" });
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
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
    const { error: insertError } = await admin.from("business_memberships").insert({ business_id: businessId, user_id: user.id, role, active: true });
    if (insertError && insertError.code !== "23505") throw insertError;
    return reply(200, { success: true, email, role, invitation_sent: invitationSent, message: invitationSent ? "Invitation sent" : "Existing account added to this business" });
  } catch (error) {
    return reply(400, { error: error instanceof Error ? error.message : "Invitation failed" });
  }
});