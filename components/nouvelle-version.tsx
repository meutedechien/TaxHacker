"use client"
import { useEffect, useState } from "react"

// après un déploiement, les boutons d'une page restée ouverte échouent (« Server Action … not found ») :
// on vérifie la version toutes les 30 s et au retour sur l'onglet, et on propose de recharger
export function NouvelleVersion() {
  const [perimee, setPerimee] = useState(false)
  useEffect(() => {
    let initiale: string | null = null
    const verifier = async () => {
      try {
        const v = await (await fetch("/version", { cache: "no-store" })).text()
        if (initiale === null) initiale = v
        else if (v !== initiale) setPerimee(true)
      } catch {} // serveur en cours de redémarrage : on réessaiera
    }
    verifier()
    const t = setInterval(verifier, 30000)
    window.addEventListener("focus", verifier)
    return () => (clearInterval(t), window.removeEventListener("focus", verifier))
  }, [])
  if (!perimee) return null
  return (
    <div className="fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-3 rounded-lg bg-foreground px-4 py-3 text-sm text-background shadow-lg">
      Comptasso a été mis à jour.
      <button
        onClick={() => location.reload()}
        className="rounded-md bg-background px-3 py-1 font-semibold text-foreground"
      >
        Recharger
      </button>
    </div>
  )
}
