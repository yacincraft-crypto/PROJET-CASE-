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
    const name = String(body.business_name || "").trim().slice(0, 80);
    const kind = String(body.kind || "cafe");
    const currency = String(body.currency_code || "DZD").toUpperCase();
    let slug = String(body.slug || "").toLowerCase();
    if (name.length < 2) return reply(400, { error: "Business name must contain at least two characters" });
    if (!["cafe", "restaurant", "coffee_shop", "other"].includes(kind)) return reply(400, { error: "Invalid business type" });
    if (!/^[A-Z]{3}$/.test(currency)) return reply(400, { error: "Currency must be a three-letter ISO code" });
    slug = slug.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
    if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(slug)) return reply(400, { error: "Invalid business slug" });

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: priorMemberships, error: priorError } = await admin.from("business_memberships")
      .select("id").eq("user_id", user.id).limit(1);
    if (priorError) throw priorError;
    if ((priorMemberships || []).length && user.app_metadata?.platform_role !== "platform_admin") {
      return reply(403, { error: "This account already belongs to a business. Ask your owner or reseller to manage access." });
    }
    const { data: business, error: businessError } = await admin.from("businesses")
      .insert({ name, slug, business_type: kind, currency })
      .select("id,name,slug,status").single();
    if (businessError) throw businessError;
    try {
      const { error: memberError } = await admin.from("business_memberships").insert({ business_id: business.id, user_id: user.id, role: "owner", active: true });
      if (memberError) throw memberError;
      const { error: subscriptionError } = await admin.from("subscriptions").insert({ business_id: business.id, plan: "starter", status: "trial", device_limit: 2 });
      if (subscriptionError) throw subscriptionError;
    } catch (error) {
      await admin.from("businesses").delete().eq("id", business.id);
      throw error;
    }
    return reply(200, { success: true, business });
  } catch (error) {
    return reply(400, { error: error instanceof Error ? error.message : "Business creation failed" });
  }
});