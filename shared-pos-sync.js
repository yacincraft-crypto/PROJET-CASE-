// Tenant-scoped shared POS state. RLS is enforced by Supabase on every request.
const EMPTY = { products: [], orders: [], expenses: [], tables: [], printers: [] };
let activeBusiness = null;
let supabase = null;
let timer = null;
let pendingPayload = null;
let saving = false;
let channel = null;
let lastRemoteAt = 0;
let pendingKey = null;

function status(message) {
  let node = document.getElementById("cc-sync-status");
  if (!node) {
    node = document.createElement("div");
    node.id = "cc-sync-status";
    node.style.cssText = "position:fixed;bottom:12px;right:12px;z-index:9998;padding:7px 11px;border-radius:9px;background:#17251f;color:white;font:11px system-ui;box-shadow:0 3px 14px #0002";
    document.body.appendChild(node);
  }
  node.textContent = message;
}
async function loadRemote() {
  const queued = pendingKey ? localStorage.getItem(pendingKey) : null;
  if (queued) {
    try {
      pendingPayload = JSON.parse(queued);
      window.CC_REPLACE_POS_DATA(pendingPayload);
      status("↻ Récupération des modifications hors ligne…");
      return;
    } catch { localStorage.removeItem(pendingKey); }
  }
  const { data, error } = await supabase.from("business_pos_state")
    .select("payload,updated_at").eq("business_id", activeBusiness.businessId).maybeSingle();
  if (error) throw error;
  if (data?.payload && typeof data.payload === "object") {
    lastRemoteAt = Date.parse(data.updated_at || "") || Date.now();
    window.CC_REPLACE_POS_DATA(data.payload);
    localStorage.setItem("cc_demo_data", JSON.stringify(data.payload));
    status("☁ Données synchronisées");
    return;
  }
  let initialPayload = EMPTY;
  const localSnapshot = localStorage.getItem("cc_demo_data");
  if (localSnapshot) {
    try {
      const parsed = JSON.parse(localSnapshot);
      if (parsed && typeof parsed === "object" && Array.isArray(parsed.products) && Array.isArray(parsed.orders)) {
        const importLocal = window.confirm("Un espace cloud vide a été détecté. Voulez-vous importer les données de cet appareil dans le nouvel espace café ?");
        if (importLocal) initialPayload = parsed;
      }
    } catch { /* Ignore invalid local cache and start with an empty workspace. */ }
  }
  const { data: created, error: insertError } = await supabase.from("business_pos_state")
    .insert({ business_id: activeBusiness.businessId, payload: initialPayload, updated_by: activeBusiness.userId })
    .select("payload,updated_at").single();
  if (insertError && insertError.code !== "23505") throw insertError;
  if (insertError?.code === "23505") {
    const { data: raced, error: reloadError } = await supabase.from("business_pos_state")
      .select("payload,updated_at").eq("business_id", activeBusiness.businessId).maybeSingle();
    if (reloadError || !raced?.payload) throw reloadError || new Error("Workspace was created by another device but could not be reloaded");
    lastRemoteAt = Date.parse(raced.updated_at || "") || Date.now();
    window.CC_REPLACE_POS_DATA(raced.payload);
    localStorage.setItem("cc_demo_data", JSON.stringify(raced.payload));
    status("☁ Données cloud récupérées");
    return;
  }
  lastRemoteAt = Date.parse(created?.updated_at || "") || Date.now();
  window.CC_REPLACE_POS_DATA(created?.payload || initialPayload);
  localStorage.setItem("cc_demo_data", JSON.stringify(created?.payload || initialPayload));
  status("☁ Espace prêt · données partagées");
}
async function flush() {
  if (saving || !pendingPayload || !activeBusiness || !navigator.onLine) return;
  saving = true;
  const payload = pendingPayload;
  pendingPayload = null;
  try {
    const { error } = await supabase.from("business_pos_state").upsert({
      business_id: activeBusiness.businessId,
      payload,
      updated_by: activeBusiness.userId,
      updated_at: new Date().toISOString()
    }, { onConflict: "business_id" });
    if (error) throw error;
    lastRemoteAt = Date.now();
    if (pendingKey) localStorage.removeItem(pendingKey);
    status("☁ Enregistré · synchronisé");
  } catch (error) {
    pendingPayload = payload;
    if (pendingKey) localStorage.setItem(pendingKey, JSON.stringify(payload));
    status("⚠ Synchronisation en attente · " + (error.message || "réseau"));
  } finally {
    saving = false;
    if (pendingPayload && navigator.onLine) setTimeout(flush, 800);
  }
}
window.CC_PERSIST_POS_DATA = (data) => {
  if (!activeBusiness) return;
  pendingPayload = structuredClone(data);
  if (pendingKey) localStorage.setItem(pendingKey, JSON.stringify(pendingPayload));
  status(navigator.onLine ? "↻ Synchronisation…" : "● Hors ligne · en attente");
  clearTimeout(timer);
  timer = setTimeout(flush, 450);
};
async function start(account) {
  if (!account?.businessId || !window.CAFE_SUPABASE || activeBusiness?.businessId === account.businessId) return;
  activeBusiness = account;
  pendingKey = "cc_pending_pos_" + account.businessId;
  supabase = window.CAFE_SUPABASE;
  status("Connexion aux données du café…");
  try {
    await loadRemote();
    if (channel) await supabase.removeChannel(channel);
    if (pendingPayload && navigator.onLine) setTimeout(flush, 250);
    channel = supabase.channel("pos-state-" + account.businessId)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "business_pos_state",
        filter: "business_id=eq." + account.businessId
      }, (event) => {
        if (event.new?.payload && !pendingPayload && !saving) {
          const changedAt = Date.parse(event.new.updated_at || "") || Date.now();
          if (changedAt > lastRemoteAt + 250) {
            lastRemoteAt = changedAt;
            window.CC_REPLACE_POS_DATA(event.new.payload);
            localStorage.setItem("cc_demo_data", JSON.stringify(event.new.payload));
            status("☁ Mise à jour reçue");
          }
        }
      }).subscribe((state) => {
        if (state === "SUBSCRIBED") status("☁ Connecté · temps réel actif");
        else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") status("⚠ Temps réel indisponible · reconnexion");
      });
  } catch (error) {
    status("⚠ Chargement cloud impossible : " + (error.message || "erreur"));
  }
}
window.addEventListener("cc-account-ready", (event) => start(event.detail));
window.addEventListener("online", () => { if (pendingPayload) flush(); });
if (window.CAFE_ACCOUNT) start(window.CAFE_ACCOUNT);
