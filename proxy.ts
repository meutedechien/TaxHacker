// Tout est réservé à l'administrateur, sauf la page des membres (/membre/…) et la connexion.
import { NextRequest, NextResponse } from "next/server"
import { COOKIE_ADMIN, estAdmin } from "./lib/secret"

export function proxy(req: NextRequest) {
  const p = req.nextUrl.pathname
  if (p.startsWith("/membre/")) {
    // jamais d'actions serveur de l'appli par ce chemin public
    if (req.headers.has("next-action")) return new NextResponse("Interdit", { status: 403 })
    return NextResponse.next()
  }
  if (p === "/connexion" || estAdmin(req.cookies.get(COOKIE_ADMIN)?.value)) return NextResponse.next()
  if (req.method !== "GET" || p.startsWith("/api/")) return new NextResponse("Connexion requise", { status: 401 })
  return NextResponse.redirect(new URL(`/connexion?suite=${encodeURIComponent(p)}`, req.url))
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|apple-touch-icon|logo/|site.webmanifest).*)"] }
