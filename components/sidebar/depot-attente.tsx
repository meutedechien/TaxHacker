"use client"

import { mettreEnAttenteAction } from "@/app/(app)/remboursements/actions"
import { useState } from "react"
import { toast } from "sonner"

export const TYPE_TRANSACTIONS = "application/x-transactions"

// entrée « En attente » du menu : on peut y glisser des transactions (depuis la liste) pour les marquer pas encore payées
export function DepotAttente({ children }: { children: React.ReactNode }) {
  const [survol, setSurvol] = useState(false)
  const accepte = (e: React.DragEvent) => e.dataTransfer.types.includes(TYPE_TRANSACTIONS)
  return (
    <div
      onDragOver={(e) => {
        if (!accepte(e)) return
        e.preventDefault()
        e.stopPropagation()
        setSurvol(true)
      }}
      onDragLeave={() => setSurvol(false)}
      onDrop={async (e) => {
        if (!accepte(e)) return
        e.preventDefault()
        e.stopPropagation()
        setSurvol(false)
        const ids: string[] = JSON.parse(e.dataTransfer.getData(TYPE_TRANSACTIONS) || "[]")
        const n = await mettreEnAttenteAction(ids)
        toast.success(`${n} transaction${n > 1 ? "s" : ""} mise${n > 1 ? "s" : ""} en attente`)
      }}
      className={`rounded-lg ${survol ? "outline-dashed outline-2 outline-primary bg-primary/10" : ""}`}
    >
      {children}
    </div>
  )
}
