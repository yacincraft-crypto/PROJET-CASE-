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
    const user = authData?.user;
    if (authError || !user) return reply(401, { error: "Valid sign-in required" });
    const body = await req.json();
    const businessId = String(body.business_id || "");
    const fingerprint = String(body.fingerprint || "");
    const deviceName = String(body.device_name || "POS device").slice(0, 100);
    const deviceType = String(body.device_type || "desktop").slice(0, 30);
    if (!/^[0-9a-f-]{36}$/i.test(businessId) || !/^[0-9a-f-]{36}$/i.test(fingerprint)) return reply(400, { error: "Invalid business or device id" });
    const { data: membership, error: memberError } = await userClient.from("business_memberships")
      .select("id").eq("business_id", businessId).eq("user_id", user.id).eq("active", true).maybeSingle();
    if (memberError || !membership) return reply(403, { error: "Active business membership required" });
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: business, error: businessError } = await admin.from("businesses").select("status").eq("id", businessId).maybeSingle();
    if (businessError || business?.status !== "active") return reply(403, { error: "This business is not active" });
    const { data: subscription, error: subError } = await admin.from("subscriptions").select("status,device_limit,ends_at").eq("business_id", businessId).maybeSingle();
    if (subError || !subscription || !["trial", "active"].includes(subscription.status)) return reply(403, { error: "Subscription is not active" });
    if (subscription.ends_at && new Date(subscription.ends_at).getTime() < Date.now()) return reply(403, { error: "Subscription has expired" });
    const { data: existing, error: existingError } = await admin.from("business_devices").select("id,active").eq("business_id", businessId).eq("device_fingerprint", fingerprint).maybeSingle();
    if (existingError) throw existingError;
    if (existing && !existing.active) return reply(403, { error: "This device has been disabled by the reseller." });
    const { count, error: countError } = await admin.from("business_devices").select("id", { count: "exact", head: true }).eq("business_id", businessId).eq("active", true);
    if (countError) throw countError;
    if (!existing && (count || 0) >= subscription.device_limit) return reply(403, { error: "Device limit reached. Ask your reseller to increase the plan limit." });
    const { data: device, error: upsertError } = await admin.from("business_devices").upsert({
      business_id: businessId,
      device_fingerprint: fingerprint,
      device_name: deviceName,
      device_type: deviceType,
      active: true,
      last_seen_at: new Date().toISOString()
    }, { onConflict: "business_id,device_fingerprint" }).select("id,active").single();
    if (upsertError) throw upsertError;
    return reply(200, { success: true, device_id: device.id, device_limit: subscription.device_limit, active_devices: (count || 0) + (existing ? 0 : 1) });
  } catch (error) {
    return reply(400, { error: error instanceof Error ? error.message : "Device registration failed" });
  }
});