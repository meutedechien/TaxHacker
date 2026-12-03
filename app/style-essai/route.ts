import { NextRequest, NextResponse } from "next/server"

// bascule le style d'essai (Memphis) ↔ le style actuel, ou avec ?nuit le mode nuit ↔ jour,
// puis revient à la page d'où l'on vient
export async function GET(req: NextRequest) {
  const [cle, valeur] = req.nextUrl.searchParams.has("nuit") ? ["th_nuit", "1"] : ["th_style", "memphis"]
  const r = NextResponse.redirect(new URL(req.headers.get("referer") || "/dashboard", req.url))
  if (req.cookies.get(cle)?.value === valeur) r.cookies.delete(cle)
  else r.cookies.set(cle, valeur, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" })
  return r
}
