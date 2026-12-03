"use client"

import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useEffect, useState } from "react"

// Pictogrammes de la base Iconify (icones.js.org), servis par api.iconify.design.
// Affichage : copie locale via /api/icon (voir app/api/icon). Recherche : directement chez Iconify.
const API = "https://api.iconify.design"
const SETS = "lucide,tabler,mdi"

export function IconifyIcon({ icon, color, size = 20 }: { icon?: string | null; color?: string; size?: number }) {
  if (!icon || !icon.includes(":"))
    return <span style={{ width: size, height: size }} className="inline-block shrink-0" />
  const [set, name] = icon.split(":")
  // le SVG sert de masque, teinté avec la couleur de la catégorie (un seul fichier par picto)
  const url = `url(/api/icon/${set}/${name})`
  return (
    <span
      role="img"
      aria-label={icon}
      className="inline-block shrink-0"
      style={{
        width: size,
        height: size,
        backgroundColor: color || "currentColor",
        WebkitMask: `${url} center / contain no-repeat`,
        mask: `${url} center / contain no-repeat`,
      }}
    />
  )
}

export function IconPicker({
  value,
  color,
  onChange,
}: {
  value?: string | null
  color?: string
  suggestion?: string
  onChange: (icon: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<string[]>([])

  // à l'ouverture seulement (sinon effacer la dernière lettre remettait le texte) :
  // la recherche Iconify est en anglais, on part du picto actuel (« shield-check » → « shield check »)
  const ouvrir = (o: boolean) => {
    if (o) setQuery((value?.split(":")[1] || "").replace(/-/g, " ") || "tag")
    setOpen(o)
  }

  useEffect(() => {
    if (!query.trim()) return setResults([])
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`${API}/search?query=${encodeURIComponent(query)}&prefixes=${SETS}&limit=64`)
        setResults(((await r.json()).icons as string[]) || [])
      } catch {
        setResults([])
      }
    }, 300)
    return () => clearTimeout(t)
  }, [query])

  return (
    <Popover open={open} onOpenChange={ouvrir}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Changer le pictogramme"
          className="flex items-center gap-1 rounded-md border p-1.5 hover:bg-muted"
        >
          <IconifyIcon icon={value} color={color} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 space-y-2">
        <Input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Chercher (en anglais : food, car, music…)"
        />
        <div className="grid grid-cols-8 gap-1 max-h-60 overflow-auto">
          {results.map((icon) => (
            <button
              key={icon}
              type="button"
              title={icon}
              className={`rounded p-1 hover:bg-muted ${icon === value ? "ring-2 ring-primary" : ""}`}
              onClick={() => {
                onChange(icon)
                setOpen(false)
              }}
            >
              <IconifyIcon icon={icon} color={color} />
            </button>
          ))}
          {query && results.length === 0 && <p className="col-span-8 text-sm text-muted-foreground">Aucun résultat.</p>}
        </div>
        <a
          href="https://icones.js.org"
          target="_blank"
          rel="noreferrer"
          className="block text-xs text-muted-foreground underline"
        >
          Parcourir toute la base sur icones.js.org
        </a>
      </PopoverContent>
    </Popover>
  )
}
