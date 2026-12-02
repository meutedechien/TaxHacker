// Page publique d'un membre (ouverte depuis Internet par le Funnel) : HTML autonome, tout passe par ./api avec le code.
import { echapper, pageSimple } from "@/lib/page-simple"
import { trouverMembre } from "@/lib/membres"

export async function GET(_req: Request, { params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params
  const m = await trouverMembre(jeton)
  if (!m) return new Response("Lien inconnu ou désactivé.", { status: 404 })
  return pageSimple(
    "Envoyer un ticket",
    `<h1>Salut ${echapper(m.nom)} 👋</h1>
<p class="nb">Envoie ici tes tickets et factures pour l'association.</p>
<form id="fCode" class="carte" hidden>
  <label>Ton code <input name="code" inputmode="numeric" autocomplete="one-time-code" required></label>
  <p class="erreur" id="eCode"></p><button>Entrer</button>
</form>
<div id="espace" hidden>
<form id="fNouveau" class="carte" hidden>
  <b id="tNouveau">Choisis ton propre code</b>
  <p class="nb" id="nNouveau">Le code reçu est provisoire. Choisis-en un que tu retiendras (4 à 8 chiffres).</p>
  <label>Nouveau code <input name="nouveau" inputmode="numeric" pattern="[0-9]{4,8}" required autocomplete="new-password"></label>
  <label>Encore une fois <input name="nouveau2" inputmode="numeric" required autocomplete="new-password"></label>
  <p class="erreur" id="eNouveau"></p><button>Enregistrer mon code</button>
</form>
<form id="fEnvoi" class="carte">
  <label>Photo ou PDF du ticket <input type="file" name="fichiers" accept="image/*,application/pdf" multiple required></label>
  <label>C'était pour quoi ? <input name="description" placeholder="ex. vis pour le décor"></label>
  <label class="case"><input type="checkbox" name="aRembourser" value="1"> Payé avec mon argent : à me rembourser</label>
  <div class="feuille"><i></i><i></i><i></i><i></i><b></b></div>
  <p id="msg"></p><button id="bEnvoi">📷 Envoyer</button>
</form>
<div class="carte"><b>Mes tickets</b><div id="liste" class="nb">…</div></div>
<p class="nb"><a href="#" id="changer">Changer mon code</a> · <a href="#" id="oublier">Oublier ce téléphone</a></p>
</div>`,
    `
const api = location.pathname.replace(/\\/$/, "") + "/api", $ = (s) => document.querySelector(s)
let code = ""; try { code = localStorage.getItem("code") || "" } catch {}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";")
async function appel(action, corps) {
  const fd = corps || new FormData(); fd.set("action", action)
  const r = await fetch(api, { method: "POST", body: fd, headers: { "X-Code": code } })
  const j = await r.json().catch(() => ({ erreur: "Réponse illisible" }))
  if (!r.ok) throw Object.assign(new Error(j.erreur || r.statusText), { status: r.status })
  return j
}
async function liste() {
  try {
    const { tickets, provisoire } = await appel("liste")
    if (provisoire) $("#fNouveau").hidden = false
    $("#liste").innerHTML = tickets.length ? tickets.map((t) => '<div class="ticket"><span>' + esc(t.quoi) + "<br><small>" + esc(t.statut) + "</small></span><b>" +
      (t.montant != null ? (t.montant / 100).toFixed(2) + " " + esc(t.devise) : "") + "</b></div>").join("") : "Rien pour l'instant."
  } catch (e) { if (e.status === 401) demanderCode(); else $("#liste").textContent = e.message }
}
function demanderCode(msg) { $("#espace").hidden = true; $("#fCode").hidden = false; $("#eCode").textContent = msg || "" }
function ouvrir() { $("#fCode").hidden = true; $("#espace").hidden = false; liste() }
$("#fCode").onsubmit = async (e) => {
  e.preventDefault(); code = new FormData(e.target).get("code").trim()
  try { await appel("liste"); try { localStorage.setItem("code", code) } catch {}; ouvrir() }
  catch (err) { demanderCode(err.status === 429 ? "Trop d'essais : réessaie dans 15 minutes." : "Code incorrect.") }
}
$("#fEnvoi").onsubmit = async (e) => {
  e.preventDefault(); const f = e.target, b = $("#bEnvoi")
  b.disabled = true; b.textContent = "Envoi…"; f.classList.add("envoi"); $("#msg").textContent = ""
  try {
    const r = await appel("envoyer", new FormData(f))
    $("#msg").className = "ok"; $("#msg").textContent = "✔ " + r.count + " envoyé" + (r.count > 1 ? "s" : "") + ". Merci !" + (r.erreur ? "\\n" + r.erreur : ""); f.reset()
  } catch (err) { $("#msg").className = "erreur"; $("#msg").textContent = err.message }
  f.classList.remove("envoi"); b.disabled = false; b.textContent = "📷 Envoyer"; liste()
}
$("#changer").onclick = (e) => { e.preventDefault(); $("#tNouveau").textContent = "Changer mon code"; $("#nNouveau").textContent = "4 à 8 chiffres."; $("#fNouveau").hidden = false; $("#fNouveau").scrollIntoView({ behavior: "smooth" }) }
$("#fNouveau").onsubmit = async (e) => {
  e.preventDefault(); const fd = new FormData(e.target)
  if (fd.get("nouveau") !== fd.get("nouveau2")) return void ($("#eNouveau").textContent = "Les deux codes sont différents.")
  try {
    await appel("code", fd); code = String(fd.get("nouveau")); try { localStorage.setItem("code", code) } catch {}
    e.target.reset(); e.target.hidden = true; $("#msg").className = "ok"; $("#msg").textContent = "✔ Ton code est enregistré."
  } catch (err) { $("#eNouveau").textContent = err.message }
}
$("#oublier").onclick = (e) => { e.preventDefault(); try { localStorage.removeItem("code") } catch {}; code = ""; demanderCode() }
code ? ouvrir() : demanderCode()
`
  )
}
