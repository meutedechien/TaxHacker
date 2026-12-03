import { Depot } from "./depot"

export const metadata = { title: "Envoyer un ticket", appleWebApp: { capable: true, title: "Tickets" } }

// ASSOCIATIONS="Tambour ni Trompette=7331;Club Minigolf Riviera=7332" (port de chaque instance)
export default function DepotPage() {
  const assos = (
    process.env.ASSOCIATIONS || `${process.env.ASSO_NOM || "Mon association"}=${process.env.ASSO_PORT || "7331"}`
  )
    .split(";")
    .map((x) => x.split("="))
    .filter((x) => x.length === 2)
    .map(([nom, port]) => ({ nom: nom.trim(), port: port.trim() }))
  return <Depot assos={assos} />
}
