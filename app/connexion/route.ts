// Connexion de l'administrateur. Premier passage : on choisit son mot de passe.
import { bloque, COOKIE_ADMIN, definirAdmin, hashAdmin, jetonAdmin, noterEssai, verifier } from "@/lib/secret"
import { echapper, pageSimple } from "@/lib/page-simple"
import { NextRequest, NextResponse } from "next/server"

const suiteSure = (s: string | null) => (s && s.startsWith("/") && !s.startsWith("//") ? s : "/")

function formulaire(suite: string, erreur = "") {
  const premier = !hashAdmin()
  return pageSimple(
    "Connexion",
    `<h1>${premier ? "Choisis ton mot de passe" : "Connexion"}</h1>
<p class="nb">${premier ? "Il protégera la compta : seuls les membres, avec leur lien et leur code, pourront envoyer des tickets." : "Espace administrateur de la compta."}</p>
<form method="post" class="carte">
  <input type="hidden" name="suite" value="${echapper(suite)}">
  <label>Mot de passe <input type="password" name="mdp" required minlength="${premier ? 8 : 1}" autocomplete="${premier ? "new-password" : "current-password"}" autofocus></label>
  ${premier ? '<label>Encore une fois <input type="password" name="mdp2" required autocomplete="new-password"></label>' : ""}
  ${erreur ? `<p class="erreur">${echapper(erreur)}</p>` : ""}
  <button>${premier ? "Enregistrer" : "Entrer"}</button>
</form>`
  )
}

export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.has("sortir")) {
    const r = NextResponse.redirect(new URL("/connexion", req.url), 303)
    r.cookies.delete(COOKIE_ADMIN)
    return r
  }
  return formulaire(suiteSure(req.nextUrl.searchParams.get("suite")))
}

export async function POST(req: NextRequest) {
  const f = await req.formData()
  const mdp = String(f.get("mdp") || ""),
    suite = suiteSure(String(f.get("suite") || "/"))
  let h = hashAdmin()
  if (!h) {
    if (mdp.length < 8) return formulaire(suite, "Au moins 8 caractères.")
    if (mdp !== f.get("mdp2")) return formulaire(suite, "Les deux mots de passe sont différents.")
    definirAdmin(mdp)
    h = hashAdmin()!
  } else {
    if (bloque("admin")) return formulaire(suite, "Trop d'essais. Réessaie dans 15 minutes.")
    const ok = verifier(mdp, h)
    noterEssai("admin", ok)
    if (!ok) return formulaire(suite, "Mot de passe incorrect.")
  }
  const r = NextResponse.redirect(new URL(suite, req.url), 303)
  r.cookies.set(COOKIE_ADMIN, jetonAdmin(h), { httpOnly: true, sameSite: "lax", maxAge: 365 * 24 * 3600, path: "/" })
  return r
}
