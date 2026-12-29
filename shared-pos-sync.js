// Tenant-scoped shared POS state. RLS is enforced by Supabase on every request.
const EMPTY = { products: [], orders: [], expenses: [], tables: [], printers: [] };
function hasBusinessRecords(payload) {
  return ["products", "orders", "expenses", "tables"].some(key => Array.isArray(payload?.[key]) && payload[key].length > 0);
}
let activeBusiness = null;
let supabase = null;
let timer = null;
let pendingPayload = null;
let saving = false;
let pollTimer = null;
let lastRemoteAt = 0;
let lastRemoteVersion = 0;
let pendingKey = null;
let conflictKey = null;
let conflictPayload = null;
let knownOrderIds = new Set();
let orderAudioContext = null;
let orderAudioUnlocked = false;

function unlockOrderAudio() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!orderAudioContext) orderAudioContext = new AudioContextClass();
    if (orderAudioContext.state === "suspended") orderAudioContext.resume();
    orderAudioUnlocked = true;
  } catch (_) { /* Audio is optional; never interrupt order handling. */ }
}
function playIncomingOrderChime() {
  if (!orderAudioUnlocked || !orderAudioContext) return;
  try {
    if (orderAudioContext.state === "suspended") orderAudioContext.resume();
    const now = orderAudioContext.currentTime;
    [880, 1174.66].forEach((frequency, index) => {
      const oscillator = orderAudioContext.createOscillator();
      const gain = orderAudioContext.createGain();
      const startAt = now + index * 0.105;
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, startAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.16, startAt + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.19);
      oscillator.connect(gain);
      gain.connect(orderAudioContext.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + 0.2);
    });
  } catch (_) { /* Keep POS functional if audio output is unavailable. */ }
}
function rememberExistingOrders(payload) {
  knownOrderIds = new Set((Array.isArray(payload?.orders) ? payload.orders : []).map(order => String(order.id)));
}
function notifyForNewOrders(payload) {
  const orders = Array.isArray(payload?.orders) ? payload.orders : [];
  const incoming = orders.filter(order => !knownOrderIds.has(String(order.id)));
  orders.forEach(order => knownOrderIds.add(String(order.id)));
  if (incoming.length) {
    playIncomingOrderChime();
    status(incoming.length === 1 ? "🔔 Nouvelle commande reçue" : "🔔 " + incoming.length + " nouvelles commandes reçues");
  }
}
document.addEventListener("pointerdown", unlockOrderAudio, { passive: true });
document.addEventListener("keydown", unlockOrderAudio);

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
function showConflictExport() {
  let node = document.getElementById("cc-sync-conflict-export");
  if (node) return;
  node = document.createElement("button");
  node.id = "cc-sync-conflict-export";
  node.textContent = "Exporter ma copie locale";
  node.style.cssText = "position:fixed;bottom:48px;right:12px;z-index:9998;padding:8px 12px;border:0;border-radius:8px;background:#a65c16;color:white;font:12px system-ui";
  node.onclick = () => {
    const payload = conflictPayload || (conflictKey ? JSON.parse(localStorage.getItem(conflictKey) || "null") : null);
    if (!payload) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));
    const a = document.createElement("a"); a.href = url; a.download = "cafe-comptoir-sync-conflict.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  document.body.appendChild(node);
}
async function loadRemote() {
  const conflict = conflictKey ? localStorage.getItem(conflictKey) : null;
  if (conflict) {
    try { conflictPayload = JSON.parse(conflict); } catch { conflictPayload = null; localStorage.removeItem(conflictKey); }
  }
  const queued = conflictPayload ? null : (pendingKey ? localStorage.getItem(pendingKey) : null);
  const { data, error } = await supabase.from("business_pos_state_visible")
    .select("payload,updated_at,version").eq("business_id", activeBusiness.businessId).maybeSingle();
  if (error) throw error;
  if (data?.payload && typeof data.payload === "object") {
    lastRemoteAt = Date.parse(data.updated_at || "") || Date.now();
    lastRemoteVersion = Number(data.version) || 1;
    if (queued) {
      try {
        pendingPayload = JSON.parse(queued);
        window.CC_REPLACE_POS_DATA(pendingPayload);
        status("↻ Modifications hors ligne prêtes à synchroniser…");
        return;
      } catch { localStorage.removeItem(pendingKey); }
    }
    // A first-login session may have created an empty cloud row before local demo
    // data was imported. Offer a one-time import while that row is still version 1.
    if (lastRemoteVersion <= 1 && !hasBusinessRecords(data.payload)) {
      const localSnapshot = localStorage.getItem("cc_demo_data");
      if (localSnapshot) {
        try {
          const localPayload = JSON.parse(localSnapshot);
          if (localPayload && typeof localPayload === "object" && hasBusinessRecords(localPayload)) {
            const importLocal = window.confirm("Les données de cet appareil ne sont pas encore dans le cloud. Voulez-vous les importer dans votre espace café pour les retrouver sur vos autres appareils ?");
            if (importLocal) {
              pendingPayload = localPayload;
              window.CC_REPLACE_POS_DATA(localPayload);
              localStorage.setItem("cc_demo_data", JSON.stringify(localPayload));
              status("↻ Import des données locales vers le cloud…");
              return;
            }
          }
        } catch { /* Ignore invalid local cache. */ }
      }
    }
    window.CC_REPLACE_POS_DATA(data.payload);
    localStorage.setItem("cc_demo_data", JSON.stringify(data.payload));
    status(conflictPayload ? "⚠ Conflit de synchronisation : une copie locale a été conservée" : "☁ Données synchronisées");
    if (conflictPayload) showConflictExport();
    return;
  }
  if (queued) {
    try {
      pendingPayload = JSON.parse(queued);
      status("↻ Récupération des modifications hors ligne…");
    } catch { localStorage.removeItem(pendingKey); }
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
    .select("version,updated_at").single();
  if (insertError && insertError.code !== "23505") throw insertError;
  if (insertError?.code === "23505") {
    const { data: raced, error: reloadError } = await supabase.from("business_pos_state_visible")
      .select("payload,updated_at,version").eq("business_id", activeBusiness.businessId).maybeSingle();
    if (reloadError || !raced?.payload) throw reloadError || new Error("Workspace was created by another device but could not be reloaded");
    lastRemoteAt = Date.parse(raced.updated_at || "") || Date.now();
    lastRemoteVersion = Number(raced.version) || 1;
    window.CC_REPLACE_POS_DATA(raced.payload);
    localStorage.setItem("cc_demo_data", JSON.stringify(raced.payload));
    status("☁ Données cloud récupérées");
    return;
  }
  lastRemoteAt = Date.parse(created?.updated_at || "") || Date.now();
  lastRemoteVersion = Number(created?.version) || 1;
  window.CC_REPLACE_POS_DATA(created?.payload || initialPayload);
  localStorage.setItem("cc_demo_data", JSON.stringify(created?.payload || initialPayload));
  status("☁ Espace prêt · données partagées");
}
async function pollRemote() {
  if (!activeBusiness || !supabase || !navigator.onLine || pendingPayload || saving) return;
  const { data, error } = await supabase.from("business_pos_state_visible")
    .select("payload,version,updated_at").eq("business_id", activeBusiness.businessId).maybeSingle();
  if (error) { status("⚠ Vérification cloud impossible · " + error.message); return; }
  const version = Number(data?.version) || 0;
  if (data?.payload && version > lastRemoteVersion) {
    lastRemoteVersion = version;
    lastRemoteAt = Date.parse(data.updated_at || "") || Date.now();
    notifyForNewOrders(data.payload);
    window.CC_REPLACE_POS_DATA(data.payload);
    localStorage.setItem("cc_demo_data", JSON.stringify(data.payload));
    status("☁ Mise à jour reçue");
  }
}
async function flush() {
  if (saving || !pendingPayload || !activeBusiness || !navigator.onLine) return;
  saving = true;
  const payload = pendingPayload;
  pendingPayload = null;
  try {
    const expectedVersion = lastRemoteVersion;
    const { data: saved, error } = await supabase.from("business_pos_state")
      .update({ payload, updated_by: activeBusiness.userId, updated_at: new Date().toISOString() })
      .eq("business_id", activeBusiness.businessId)
      .eq("version", expectedVersion)
      .select("version,updated_at")
      .maybeSingle();
    if (error) throw error;
    if (!saved) {
      conflictPayload = payload;
      if (conflictKey) localStorage.setItem(conflictKey, JSON.stringify(payload));
      if (pendingKey) localStorage.removeItem(pendingKey);
      const { data: latest, error: reloadError } = await supabase.from("business_pos_state_visible")
        .select("payload,updated_at,version").eq("business_id", activeBusiness.businessId).maybeSingle();
      if (reloadError) throw reloadError;
      if (latest?.payload) {
        lastRemoteVersion = Number(latest.version) || expectedVersion;
        lastRemoteAt = Date.parse(latest.updated_at || "") || Date.now();
        window.CC_REPLACE_POS_DATA(latest.payload);
        localStorage.setItem("cc_demo_data", JSON.stringify(latest.payload));
      }
      status("⚠ Conflit : copie locale conservée, exportez-la avant de fusionner");
      showConflictExport();
      return;
    }
    lastRemoteVersion = Number(saved.version) || expectedVersion + 1;
    lastRemoteAt = Date.parse(saved.updated_at || "") || Date.now();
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
  conflictKey = "cc_conflict_pos_" + account.businessId;
  supabase = window.CAFE_SUPABASE;
  status("Connexion aux données du café…");
  try {
    await loadRemote();
    try { rememberExistingOrders(JSON.parse(localStorage.getItem("cc_demo_data") || "null")); } catch (_) { rememberExistingOrders(null); }
    if (pollTimer) clearInterval(pollTimer);
    if (pendingPayload && navigator.onLine) setTimeout(flush, 250);
    pollTimer = setInterval(pollRemote, 2500);
    status(conflictPayload ? "⚠ Copie locale en conflit conservée" : "☁ Données synchronisées · synchronisation cloud active");
  } catch (error) {
    status("⚠ Chargement cloud impossible : " + (error.message || "erreur"));
  }
}
window.addEventListener("cc-account-ready", (event) => start(event.detail));
window.addEventListener("online", () => { if (pendingPayload) flush(); });
if (window.CAFE_ACCOUNT) start(window.CAFE_ACCOUNT);
