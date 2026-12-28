// Supabase account gate for Café Comptoir. Uses only the public publishable key.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cfg = window.CAFE_SUPABASE_CONFIG;
const root = document.createElement("div");
root.id = "cc-account-gate";
root.innerHTML = `
<style>
#cc-account-gate{position:fixed;inset:0;z-index:10000;background:#f3f6f2;color:#17251f;display:grid;place-items:center;padding:20px;font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
#cc-account-gate .panel{width:min(440px,100%);background:white;border:1px solid #e1e8e1;border-radius:20px;padding:26px;box-shadow:0 18px 60px #10201818}
#cc-account-gate h1{margin:0 0 5px;font-size:24px}#cc-account-gate p{color:#65746a;margin:0 0 18px}
#cc-account-gate label{display:block;font-size:12px;font-weight:700;margin:12px 0 5px}
#cc-account-gate input,#cc-account-gate select{width:100%;padding:12px;border:1px solid #dce4dc;border-radius:9px;background:white;color:#17251f}
#cc-account-gate button{width:100%;padding:12px;border:0;border-radius:9px;background:#1d694c;color:white;font-weight:700;margin-top:14px;cursor:pointer}
#cc-account-gate button.secondary{background:#edf4ef;color:#1d694c}
#cc-account-gate .switch{display:flex;gap:8px;margin:12px 0}#cc-account-gate .switch button{margin:0}
#cc-account-gate .msg{margin-top:12px;color:#9b3f37;white-space:pre-wrap;font-size:12px}
#cc-account-gate .hidden{display:none}#cc-account-gate .brand{font-size:28px;margin-bottom:12px}
#cc-account-user{display:flex;align-items:center;gap:8px}
#cc-account-user button{border:1px solid #dce4dc;border-radius:8px;background:#fff;padding:7px 10px;color:#17251f;cursor:pointer}
</style>
<div class="panel">
<div class="brand">☕</div><h1>Café Comptoir</h1><p>Connectez-vous à votre espace professionnel.</p>
<div class="switch"><button id="cc-login-tab">Connexion</button><button id="cc-signup-tab" class="secondary">Créer un compte</button></div>
<form id="cc-auth-form">
<div id="cc-business-wrap" class="hidden"><label>Nom du café / restaurant</label><input id="cc-business" minlength="2" maxlength="80" placeholder="Mon café"></div>
<label>Adresse e-mail</label><input id="cc-email" type="email" autocomplete="username" required>
<label>Mot de passe</label><input id="cc-password" type="password" autocomplete="current-password" minlength="8" required>
<button id="cc-submit" type="submit">Se connecter</button>
</form><div id="cc-message" class="msg" role="status"></div>
</div>`;
document.body.appendChild(root);

if (!cfg?.url || !cfg?.publishableKey) {
  root.querySelector("#cc-message").textContent = "Configuration Supabase absente. Vérifiez supabase-client-config.js.";
} else {
  const supabase = createClient(cfg.url, cfg.publishableKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  let mode = "login";
  let needsBusiness = false;
  const $ = (s) => root.querySelector(s);
  const msg = (s, error=false) => { $("#cc-message").style.color = error ? "#a13f37" : "#26714d"; $("#cc-message").textContent = s || ""; };
  function setMode(next) {
    mode = next;
    $("#cc-business-wrap").classList.toggle("hidden", mode !== "signup");
    $("#cc-submit").textContent = mode === "signup" ? "Créer mon espace" : "Se connecter";
    $("#cc-login-tab").classList.toggle("secondary", mode !== "login");
    $("#cc-signup-tab").classList.toggle("secondary", mode !== "signup");
    $("#cc-password").autocomplete = mode === "signup" ? "new-password" : "current-password";
    msg("");
  }
  $("#cc-login-tab").onclick = () => setMode("login");
  $("#cc-signup-tab").onclick = () => setMode("signup");

  async function activateWorkspace(user, membership) {
    msg("Vérification de la licence de cet appareil…");
    let fingerprint = localStorage.getItem("cc_device_fingerprint");
    if (!fingerprint) {
      fingerprint = crypto.randomUUID ? crypto.randomUUID() : ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
      localStorage.setItem("cc_device_fingerprint", fingerprint);
    }
    const deviceType = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? "mobile" : "desktop";
    const { data: device, error: deviceError } = await supabase.functions.invoke("register-device", {
      body: { business_id: membership.business_id, fingerprint, device_name: (navigator.platform || "POS") + " · " + deviceType, device_type: deviceType }
    });
    if (deviceError || device?.error) {
      msg("Accès refusé : " + (device?.error || deviceError.message), true);
      return;
    }
    window.CAFE_ACCOUNT = { userId: user.id, email: user.email, businessId: membership.business_id, role: membership.role, businessName: membership.businesses.name, businessSettings: membership.businesses.settings || {}, currency: membership.businesses.currency || 'DZD', deviceId: device.device_id };
    window.CAFE_SUPABASE = supabase;
    window.CAFE_RECHECK_DEVICE = async () => {
      const { data: check, error: checkError } = await supabase.functions.invoke("register-device", {
        body: { business_id: membership.business_id, fingerprint, device_name: (navigator.platform || "POS") + " · " + deviceType, device_type: deviceType }
      });
      if (checkError || check?.error) {
        alert("Cet appareil n'est plus autorisé : " + (check?.error || checkError.message));
        await supabase.auth.signOut();
        location.reload();
      }
    };
    if (window.CAFE_DEVICE_HEARTBEAT) clearInterval(window.CAFE_DEVICE_HEARTBEAT);
    window.CAFE_DEVICE_HEARTBEAT = setInterval(window.CAFE_RECHECK_DEVICE, 300000);
    window.dispatchEvent(new CustomEvent("cc-account-ready", { detail: window.CAFE_ACCOUNT }));
    root.remove();
    const top = document.querySelector(".topright");
    if (top && !document.getElementById("cc-account-user")) {
      const holder = document.createElement("div"); holder.id = "cc-account-user";
      holder.innerHTML = '<span title="Compte connecté" style="font-size:11px;color:#526257;max-width:180px;overflow:hidden;text-overflow:ellipsis"></span><button type="button">Déconnexion</button>';
      holder.querySelector("span").textContent = membership.businesses.name + " · " + membership.role;
      holder.querySelector("button").onclick = async () => { await supabase.auth.signOut(); location.reload(); };
      top.appendChild(holder);
    }
  }

  async function showWorkspace(user) {
    msg("Vérification des accès…");
    const platformAdmin = user.app_metadata?.platform_role === "platform_admin";
    window.CAFE_PLATFORM_ADMIN = platformAdmin;
    window.CAFE_SUPABASE = supabase;
    const { data: memberships, error } = await supabase.from("business_memberships")
      .select("business_id,role,active,businesses(id,name,status,settings,currency)")
      .eq("user_id", user.id).eq("active", true);
    if (error) { msg("Impossible de charger vos accès : " + error.message, true); return; }
    const active = (memberships || []).filter(m => m.businesses?.status === "active");
    if (!active.length && platformAdmin) {
      window.CAFE_ACCOUNT = { userId: user.id, email: user.email, role: "platform_admin", businessId: null, businessName: "Plateforme Café Comptoir" };
      root.remove();
      const top = document.querySelector(".topright");
      if (top && !document.getElementById("cc-account-user")) {
        const holder = document.createElement("div"); holder.id = "cc-account-user";
        holder.innerHTML = '<span title="Compte revendeur" style="font-size:11px;color:#526257">Administration revendeur</span><button type="button">Déconnexion</button>';
        holder.querySelector("button").onclick = async () => { await supabase.auth.signOut(); location.reload(); };
        top.appendChild(holder);
      }
      window.dispatchEvent(new CustomEvent("cc-platform-admin-ready", { detail: window.CAFE_ACCOUNT }));
      return;
    }
    if (!active.length && memberships?.length && !platformAdmin) {
      msg("Votre établissement est suspendu ou votre accès est désactivé. Contactez le propriétaire ou le revendeur.", true);
      return;
    }
    if (!active.length) {
      needsBusiness = true;
      msg("Votre compte est connecté, mais aucun café ne lui est encore attribué. Créez un espace ci-dessous ou demandez une invitation au propriétaire.", true);
      $("#cc-business-wrap").classList.remove("hidden");
      $("#cc-business").placeholder = "Nom de votre café";
      $("#cc-submit").textContent = "Créer mon espace";
      return;
    }
    if (active.length === 1) {
      await activateWorkspace(user, active[0]);
      return;
    }
    const select = document.createElement("div");
    select.innerHTML = '<label>Choisir un établissement</label><select id="cc-business-choice"></select><button id="cc-enter-business" type="button">Ouvrir cet établissement</button>';
    const choice = select.querySelector("select");
    active.forEach((membership, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = membership.businesses.name + " — " + membership.role;
      choice.appendChild(option);
    });
    $("#cc-auth-form").classList.add("hidden");
    root.querySelector(".switch").classList.add("hidden");
    root.querySelector(".panel").appendChild(select);
    select.querySelector("button").onclick = async () => {
      const membership = active[Number(choice.value)];
      if (membership) await activateWorkspace(user, membership);
    };
    msg("Plusieurs établissements sont associés à votre compte. Choisissez celui à ouvrir.");
  }

  $("#cc-auth-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const email = $("#cc-email").value.trim();
    const password = $("#cc-password").value;
    $("#cc-submit").disabled = true; msg("Veuillez patienter…");
    try {
      if (needsBusiness) {
        const name = $("#cc-business").value.trim();
        const slug = name.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,50);
        if (slug.length < 3) throw new Error("Choisissez un nom de café plus long.");
        const { data, error } = await supabase.functions.invoke("create-business", {
          body: { business_name: name, slug, kind: "cafe", currency_code: "DZD" }
        });
        if (error || data?.error) throw new Error(data?.error || error.message);
        needsBusiness = false; msg("Espace créé. Rechargement…"); location.reload(); return;
      }
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (!data.session) {
          msg("Compte créé. Vérifiez votre boîte e-mail et confirmez l’adresse avant de vous connecter.");
        } else {
          await showWorkspace(data.user);
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await showWorkspace(data.user);
      }
    } catch (e) { msg(e.message || "Une erreur est survenue.", true); }
    finally { $("#cc-submit").disabled = false; }
  });

  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user) await showWorkspace(session.user);
  supabase.auth.onAuthStateChange((_event, session) => {
    if (!session) { if (!document.body.contains(root)) document.body.appendChild(root); }
  });
}
