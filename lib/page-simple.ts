// Petites pages HTML autonomes (connexion, page des membres) : pas de React, pas d'actions serveur exposées.
export const echapper = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export function pageSimple(titre: string, corps: string, script = "") {
  return new Response(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${echapper(titre)}</title><style>
:root { --fond:#f6f5f1; --texte:#18181b; --carte:#fff; --bord:#dcdad3; --discret:#6b6a64; --prim:#18181b; --surprim:#fff; --accent:#e8590c; }
@media (prefers-color-scheme: dark) { :root { --fond:#141413; --texte:#ecebe6; --carte:#1f1f1d; --bord:#383733; --discret:#a3a29b; --prim:#ecebe6; --surprim:#141413; } }
[hidden] { display:none !important } * { box-sizing:border-box } body { margin:0; background:var(--fond); color:var(--texte); font:16px/1.45 system-ui,-apple-system,sans-serif; }
main { max-width:460px; margin:0 auto; padding:20px 16px 40px; display:flex; flex-direction:column; gap:16px; }
h1 { font-size:24px; margin:8px 0 0; } .nb { color:var(--discret); font-size:14px; margin:0; }
.carte { background:var(--carte); border:1px solid var(--bord); border-radius:14px; padding:16px; display:flex; flex-direction:column; gap:12px; }
label { display:flex; flex-direction:column; gap:4px; font-size:14px; font-weight:600; }
input, textarea { font:inherit; color:inherit; background:var(--fond); border:1px solid var(--bord); border-radius:10px; padding:11px 12px; width:100%; }
.case { flex-direction:row; align-items:center; gap:10px; font-weight:500; } .case input { width:22px; height:22px; }
button { font:inherit; font-weight:700; border:0; border-radius:12px; padding:14px; background:var(--prim); color:var(--surprim); cursor:pointer;
  box-shadow:0 4px 0 color-mix(in srgb, var(--prim) 55%, #000); transform:translateY(-2px); transition:transform .08s, box-shadow .08s; }
button:active { transform:translateY(2px); box-shadow:0 0 0 #000; } button:disabled { opacity:.6; }
.erreur { color:#c92a2a; font-weight:600; white-space:pre-line; } .ok { font-weight:600; white-space:pre-line; }
.ticket { display:flex; justify-content:space-between; gap:8px; border-top:1px solid var(--bord); padding-top:10px; font-size:14px; }
.ticket:first-child { border-top:0; padding-top:0; } .ticket b { white-space:nowrap; }
.feuille { position:relative; width:90px; height:112px; margin:0 auto; background:#fff; border-radius:5px; box-shadow:0 6px 18px rgba(0,0,0,.18); padding:14px 11px; overflow:hidden; display:none; }
.feuille i { display:block; height:5px; background:#d4d4d4; border-radius:3px; margin:8px 0; } .feuille i:nth-child(2) { width:70% } .feuille i:nth-child(4) { width:45% }
.feuille b { position:absolute; left:0; right:0; top:0; height:3px; background:var(--accent); box-shadow:0 0 10px 2px var(--accent); animation:balayage 1.4s ease-in-out infinite; }
.envoi .feuille { display:block; animation:depli .45s cubic-bezier(.2,.9,.3,1.2) both; }
@keyframes depli { from { transform:perspective(500px) rotateX(70deg) scaleY(.3); opacity:0 } }
@keyframes balayage { 0% { top:0 } 60% { top:100% } 100% { top:0 } }
@media (prefers-reduced-motion: reduce) { * { animation:none !important; transition:none !important } }
</style></head><body><main>${corps}</main>${script ? `<script>${script}</script>` : ""}</body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer" } }
  )
}
