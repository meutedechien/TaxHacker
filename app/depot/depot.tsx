"use client"
import { useState } from "react"

export function Depot({ assos }: { assos: { nom: string; port: string }[] }) {
  const [asso, setAsso] = useState(() => {
    try {
      return localStorage.getItem("asso") || assos[0]?.port
    } catch {
      return assos[0]?.port
    }
  })
  const [etat, setEtat] = useState("")

  async function envoyer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setEtat("⏳ Envoi…")
    try {
      localStorage.setItem("asso", asso || "")
    } catch {}
    const url = `${location.protocol}//${location.hostname}:${asso}/api/depot`
    try {
      const r = await fetch(url, { method: "POST", body: new FormData(form) }).then((r) => r.json())
      if (!r.success) throw new Error(r.error)
      setEtat(`✅ ${r.count} envoyé${r.count > 1 ? "s" : ""}. L'analyse tourne, il restera à valider dans « À trier ».`)
      form.reset()
    } catch (err) {
      setEtat(`❌ ${err instanceof Error ? err.message : err}`)
    }
  }

  return (
    <main className="mx-auto max-w-md p-4">
      <h1 className="mb-4 text-2xl font-bold">Envoyer un ticket</h1>
      <form onSubmit={envoyer} className="flex flex-col gap-4">
        {assos.length > 1 && (
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">Association</span>
            <select value={asso} onChange={(e) => setAsso(e.target.value)} className="h-11 rounded-md border px-3">
              {assos.map((a) => (
                <option key={a.port} value={a.port}>
                  {a.nom}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Description (facultatif)</span>
          <input
            name="description"
            className="h-11 rounded-md border px-3"
            placeholder="ex. outillage pour l’atelier"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Photo ou PDF</span>
          <input
            name="files"
            type="file"
            multiple
            required
            accept="image/*,application/pdf"
            className="rounded-md border p-3"
          />
        </label>
        <button className="h-12 rounded-md bg-black font-semibold text-white">Envoyer</button>
        {etat && <p className="text-sm">{etat}</p>}
      </form>
    </main>
  )
}
