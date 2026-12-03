// identifiant de la version en service : change à chaque redémarrage du serveur (donc à chaque déploiement)
const demarrage = String(Date.now())
export const dynamic = "force-dynamic"
export const GET = () => new Response(demarrage, { headers: { "Cache-Control": "no-store" } })
