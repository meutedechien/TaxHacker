import { NextRequest, NextResponse } from "next/server"

// bascule le style d'essai (Risographie) ↔ le style actuel, puis revient à la page d'où l'on vient
export async function GET(req: NextRequest) {
  const actif = req.cookies.get("th_style")?.value === "riso"
  const retour = req.headers.get("referer") || "/dashboard"
  const r = NextResponse.redirect(new URL(retour, req.url))
  if (actif) r.cookies.delete("th_style")
  else r.cookies.set("th_style", "riso", { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" })
  return r
}
