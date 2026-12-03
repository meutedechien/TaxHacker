"use client"

import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { ChevronDown } from "lucide-react"
import { useState } from "react"

// Devises proposées d'office ; les autres se trouvent par la recherche.
const FAVORIS = ["CHF", "EUR", "USD"]
const PAR_DEFAUT = "CHF"
// Noms en français fournis par le navigateur (« yen japonais »…), la base ne contient que les symboles.
const nomFr = (code: string) => {
  try {
    return new Intl.DisplayNames("fr", { type: "currency" }).of(code) || code
  } catch {
    return code
  }
}

export const FormSelectCurrency = ({
  currencies,
  title,
  emptyValue,
  placeholder,
  hideIfEmpty = false,
  isRequired = false,
  name,
  value,
  defaultValue,
  onValueChange,
  disabled,
}: {
  currencies: { code: string; name: string }[]
  title?: string
  emptyValue?: string
  placeholder?: string
  hideIfEmpty?: boolean
  isRequired?: boolean
  name?: string
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  disabled?: boolean
  [key: string]: unknown
}) => {
  const fallback = hideIfEmpty || emptyValue ? "" : PAR_DEFAUT
  const [internal, setInternal] = useState<string>(defaultValue || fallback)
  const current = (value !== undefined ? value : internal) || fallback
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")

  if (hideIfEmpty && !current) return null

  const choose = (code: string) => {
    if (value === undefined) setInternal(code)
    onValueChange?.(code)
    setOpen(false)
    setQuery("")
  }

  const q = query.trim().toLowerCase()
  const list = q
    ? currencies.filter((c) => `${c.code} ${c.name} ${nomFr(c.code)}`.toLowerCase().includes(q))
    : FAVORIS.map((code) => currencies.find((c) => c.code === code) || { code, name: code })

  return (
    <span className="flex flex-col gap-1">
      {title && <span className="text-sm font-medium">{title}</span>}
      {name && <input type="hidden" name={name} value={current === "-" ? "" : current} />}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild disabled={disabled}>
          <button
            type="button"
            className={cn(
              "flex h-9 w-full min-w-[110px] items-center justify-between rounded-md border bg-background px-3 text-base",
              isRequired && !current && "bg-yellow-50"
            )}
          >
            {current && current !== "-" ? (
              current
            ) : (
              <span className="text-muted-foreground">{emptyValue || placeholder || "Devise"}</span>
            )}
            <ChevronDown className="h-4 w-4 opacity-50" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-72 max-w-[calc(100vw-2rem)] p-2 space-y-2" align="start">
          <div className="grid gap-1 max-h-64 overflow-y-auto">
            {emptyValue && !q && (
              <button
                type="button"
                className="rounded px-2 py-1.5 text-left hover:bg-muted"
                onClick={() => choose("-")}
              >
                {emptyValue}
              </button>
            )}
            {list.map((c) => (
              <button
                key={c.code}
                type="button"
                className={cn(
                  "flex min-w-0 items-center justify-between gap-2 rounded px-2 py-1.5 text-left hover:bg-muted",
                  c.code === current && "bg-muted font-semibold"
                )}
                onClick={() => choose(c.code)}
              >
                <span className="shrink-0">{c.code}</span>
                <span className="min-w-0 truncate text-sm text-muted-foreground" title={nomFr(c.code)}>
                  {nomFr(c.code)}
                </span>
              </button>
            ))}
            {q && list.length === 0 && <p className="px-2 text-sm text-muted-foreground">Aucune devise trouvée.</p>}
          </div>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="🔍 Autre devise…" />
        </PopoverContent>
      </Popover>
    </span>
  )
}
