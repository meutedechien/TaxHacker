"use client"
import Image from "next/image"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn, randomHexColor } from "@/lib/utils"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { IconPicker, IconifyIcon } from "@/components/settings/icon-picker"
import { SelectProps } from "@radix-ui/react-select"
import { format } from "date-fns"
import { CalendarIcon, Plus, Upload, X } from "lucide-react"
import { InputHTMLAttributes, TextareaHTMLAttributes, useEffect, useRef, useState } from "react"

// croix ✕ à droite d'un champ : vide le champ voisin (caché quand il est vide, grâce au placeholder " ")
function BoutonEffacer() {
  return (
    <button
      type="button"
      title="Effacer"
      aria-label="Effacer"
      className="absolute right-1.5 top-2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground peer-placeholder-shown:hidden"
      onClick={(e) => {
        e.preventDefault() // sinon le clic dans le <label> remet le focus sans effacer
        const champ = e.currentTarget.previousElementSibling as HTMLInputElement | HTMLTextAreaElement
        // setter natif + événement input : React voit le changement, champ contrôlé ou non
        const proto = champ instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
        Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(champ, "")
        champ.dispatchEvent(new Event("input", { bubbles: true }))
        champ.focus()
      }}
    >
      <X className="h-4 w-4" />
    </button>
  )
}

type FormInputProps = InputHTMLAttributes<HTMLInputElement> & {
  title?: string
  hideIfEmpty?: boolean
  isRequired?: boolean
}

export function FormInput({ title, hideIfEmpty = false, isRequired = false, ...props }: FormInputProps) {
  const isEmpty = (!props.defaultValue || props.defaultValue.toString().trim() === "") && !props.value
  // un champ masqué quand il est vide reste affiché une fois rempli (sinon il disparaît pendant qu'on l'efface)
  const dejaRempli = useRef(false)
  if (!isEmpty) dejaRempli.current = true

  if (hideIfEmpty && isEmpty && !dejaRempli.current) {
    return null
  }

  return (
    <label className="flex flex-col gap-1">
      {title && <span className="text-sm font-medium">{title}</span>}
      {props.type && props.type !== "text" ? (
        <Input
          {...props}
          id={props.id || (props as { name?: string }).name}
          className={cn("bg-background", isRequired && isEmpty && "bg-yellow-50", props.className)}
          data-1p-ignore
        />
      ) : (
        <div className="relative">
          <Input
            placeholder=" "
            {...props}
            id={props.id || (props as { name?: string }).name}
            className={cn("peer bg-background pr-8", isRequired && isEmpty && "bg-yellow-50", props.className)}
            data-1p-ignore
          />
          <BoutonEffacer />
        </div>
      )}
    </label>
  )
}

// Menu de choix (options du champ) ; « ＋ Autre… » permet d'écrire un nouveau choix, retenu à l'enregistrement.
export function FormChoice({
  title,
  name,
  options,
  value,
  onChange,
}: {
  title: string
  name: string
  options: string[]
  value: string
  onChange?: (v: string) => void
}) {
  const [val, setVal] = useState(value || "")
  const [autre, setAutre] = useState(false)
  useEffect(() => setVal(value || ""), [value])
  const set = (v: string) => {
    setVal(v)
    onChange?.(v)
  }
  const liste = val && !options.includes(val) ? [...options, val] : options
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium">{title}</span>
      {autre ? (
        <Input
          name={name}
          value={val}
          autoFocus
          placeholder="Nouveau choix…"
          onChange={(e) => set(e.target.value)}
          className="bg-background"
        />
      ) : (
        <select
          name={name}
          value={val}
          onChange={(e) => (e.target.value === "\u0000autre" ? (set(""), setAutre(true)) : set(e.target.value))}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">—</option>
          {liste.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
          <option value={"\u0000autre"}>＋ Autre…</option>
        </select>
      )}
    </label>
  )
}

type FormTextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  title?: string
  hideIfEmpty?: boolean
  isRequired?: boolean
}

export function FormTextarea({ title, hideIfEmpty = false, isRequired = false, ...props }: FormTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const isEmpty = (!props.defaultValue || props.defaultValue.toString().trim() === "") && !props.value
  // un champ masqué quand il est vide reste affiché une fois rempli (sinon il disparaît pendant qu'on l'efface)
  const dejaRempli = useRef(false)
  if (!isEmpty) dejaRempli.current = true

  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return

    const resize = () => {
      textarea.style.height = "auto"
      textarea.style.height = `${textarea.scrollHeight + 5}px`
    }

    resize() // initial resize

    textarea.addEventListener("input", resize)
    return () => textarea.removeEventListener("input", resize)
  }, [props.value, props.defaultValue])

  if (hideIfEmpty && isEmpty && !dejaRempli.current) {
    return null
  }

  return (
    <label className="flex flex-col gap-1">
      {title && <span className="text-sm font-medium">{title}</span>}
      <div className="relative">
        <Textarea
          ref={textareaRef}
          placeholder=" "
          {...props}
          id={props.id || (props as { name?: string }).name}
          className={cn("peer bg-background pr-8", isRequired && isEmpty && "bg-yellow-50", props.className)}
          data-1p-ignore
        />
        <BoutonEffacer />
      </div>
    </label>
  )
}

export const FormSelect = ({
  items,
  title,
  emptyValue,
  placeholder,
  hideIfEmpty = false,
  isRequired = false,
  onValueChange,
  name,
  id,
  onCreate,
  createLabel = "Ajouter",
  ...props
}: {
  items: Array<{ code: string; name: string; color?: string; badge?: string; logo?: string; icon?: string | null }>
  // Création à la volée (catégorie, projet…) : renvoie l'élément créé, ou un message d'erreur.
  onCreate?: (data: {
    name: string
    color: string
    icon: string
  }) => Promise<{ code: string; name: string; color?: string; icon?: string | null } | string>
  createLabel?: string
  title?: string
  emptyValue?: string
  placeholder?: string
  hideIfEmpty?: boolean
  isRequired?: boolean
  name?: string
  id?: string
} & SelectProps) => {
  const [internalValue, setInternalValue] = useState<string | undefined>(
    (props.value as string | undefined) || (props.defaultValue as string | undefined)
  )
  const isControlled = props.value !== undefined
  const selectValue = (isControlled ? (props.value as string | undefined) : internalValue) || ""
  const isEmpty = !selectValue || selectValue.toString().trim() === ""
  // un champ masqué quand il est vide reste affiché une fois rempli (sinon il disparaît pendant qu'on l'efface)
  const dejaRempli = useRef(false)
  if (!isEmpty) dejaRempli.current = true

  const [added, setAdded] = useState<typeof items>([])
  const [creating, setCreating] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [draft, setDraft] = useState({ name: "", color: randomHexColor(), icon: "lucide:tag" })
  const [createError, setCreateError] = useState("")
  const allItems = [...items, ...added.filter((a) => !items.some((i) => i.code === a.code))]

  const create = async () => {
    if (!onCreate || !draft.name.trim()) return
    const r = await onCreate({ ...draft, name: draft.name.trim() })
    if (typeof r === "string") return setCreateError(r)
    setAdded([...added, r])
    // choisir la nouvelle entrée une fois sa ligne affichée (sinon le menu la rejette et se vide)
    setTimeout(() => handleChange(r.code), 50)
    setCreating(false)
    setDraft({ name: "", color: randomHexColor(), icon: "lucide:tag" })
    setCreateError("")
  }

  const labelId = title ? `${id || name || "select"}-label` : undefined
  const controlId = id || name

  const handleChange = (v: string) => {
    if (!isControlled) setInternalValue(v)
    onValueChange?.(v)
  }

  if (hideIfEmpty && isEmpty && !dejaRempli.current) {
    return null
  }

  return (
    <span className="flex flex-col gap-1">
      {title && (
        <span className="text-sm font-medium" id={labelId}>
          {title}
        </span>
      )}
      {/* Hidden input to ensure form submissions include this value */}
      {name && <input type="hidden" name={name} value={selectValue} />}
      <Select
        {...props}
        onValueChange={handleChange}
        value={selectValue || undefined}
        open={menuOpen}
        onOpenChange={setMenuOpen}
      >
        <SelectTrigger
          id={controlId}
          aria-labelledby={labelId}
          className={cn("w-full min-w-[150px] bg-background", isRequired && isEmpty && "bg-yellow-50")}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {emptyValue && <SelectItem value="-">{emptyValue}</SelectItem>}
          {allItems.map((item) => (
            <SelectItem key={item.code} value={item.code}>
              <div className="flex items-center gap-2 text-base pr-2">
                {item.logo && <Image src={item.logo} alt={item.name} width={20} height={20} className="rounded-full" />}
                {item.badge && <Badge className="px-2">{item.badge}</Badge>}
                {!item.badge && item.icon && <IconifyIcon icon={item.icon} color={item.color} size={16} />}
                {!item.badge && !item.icon && item.color && (
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                )}
                {item.name}
              </div>
            </SelectItem>
          ))}
          {onCreate && (
            <button
              type="button"
              className="flex w-full items-center gap-2 border-t mt-1 px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted rounded-sm"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                setMenuOpen(false)
                setCreating(true)
              }}
            >
              <Plus className="h-4 w-4" /> {createLabel}
            </button>
          )}
        </SelectContent>
      </Select>
      {onCreate && (
        <Dialog open={creating} onOpenChange={setCreating}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>{createLabel}</DialogTitle>
            </DialogHeader>
            <div className="flex items-center gap-2">
              <IconPicker value={draft.icon} color={draft.color} onChange={(icon) => setDraft({ ...draft, icon })} />
              <input
                type="color"
                aria-label="Couleur"
                className="h-9 w-9 cursor-pointer rounded border bg-transparent"
                value={draft.color}
                onChange={(e) => setDraft({ ...draft, color: e.target.value })}
              />
              <Input
                autoFocus
                placeholder="Nom"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    create()
                  }
                }}
              />
            </div>
            {createError && <p className="text-sm text-red-600">{createError}</p>}
            <Button type="button" onClick={create} disabled={!draft.name.trim()}>
              Créer
            </Button>
          </DialogContent>
        </Dialog>
      )}
    </span>
  )
}

export const FormDate = ({
  name,
  title,
  placeholder = "Choisir une date",
  defaultValue,
  ...props
}: {
  name: string
  title?: string
  placeholder?: string
  defaultValue?: Date
}) => {
  // une date illisible (ex. lue de travers par l’IA) ne doit pas faire planter la page
  const [date, setDate] = useState<Date | undefined>(
    defaultValue && !isNaN(defaultValue.getTime()) ? defaultValue : undefined
  )
  const [manualInput, setManualInput] = useState<string>(date ? format(date, "yyyy-MM-dd") : "")

  const handleDateSelect = (newDate: Date | undefined) => {
    setDate(newDate)
    setManualInput(newDate ? format(newDate, "yyyy-MM-dd") : "")
  }

  const handleManualInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setManualInput(e.target.value)
    setDate(undefined)
    try {
      const newDate = new Date(e.currentTarget.value)
      if (!isNaN(newDate.getTime())) {
        setDate(newDate)
      }
    } catch {}
  }

  return (
    <label className="flex flex-col gap-1">
      {title && <span className="text-sm font-medium">{title}</span>}
      <div className="relative">
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant={"outline"}
              className={cn(
                "w-full justify-start text-left font-normal bg-background",
                !date && "text-muted-foreground"
              )}
            >
              {date ? format(date, "PPP") : placeholder}
              <CalendarIcon className="ml-1 h-4 w-4 text-muted-foreground" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-1 flex flex-col gap-2" align="start">
            <Input
              type="text"
              name={name}
              value={manualInput}
              onChange={handleManualInputChange}
              className="text-center"
            />
            <Calendar mode="single" selected={date} onSelect={handleDateSelect} autoFocus {...props} />
          </PopoverContent>
        </Popover>
      </div>
    </label>
  )
}

export const FormAvatar = ({
  title,
  defaultValue,
  className,
  onChange,
  ...props
}: {
  title?: string
  defaultValue?: string
  className?: string
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void
} & InputHTMLAttributes<HTMLInputElement>) => {
  const [preview, setPreview] = useState<string | null>(defaultValue || null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onloadend = () => {
        setPreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }

    // Call the original onChange if provided
    if (onChange) {
      onChange(e)
    }
  }

  return (
    <label className="inline-block">
      {title && <span className="text-sm font-medium">{title}</span>}
      <div className={cn("relative group", className)}>
        <div className="absolute inset-0 flex items-center justify-center bg-background rounded-lg overflow-hidden">
          {preview ? (
            // next/image doesn't support arbitrary user-uploaded data/blob URLs without
            // extra config; this is a lightweight client-side avatar preview.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Aperçu de l’avatar" className="w-full h-full object-contain" />
          ) : (
            <div className="w-full h-full bg-muted flex items-center justify-center">
              <span className="text-muted-foreground">Pas d’image</span>
            </div>
          )}
        </div>
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg">
          <input
            type="file"
            accept="image/*"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            onChange={handleFileChange}
            {...props}
          />
          <Upload className="z-10 bg-white/30 text-white p-1 rounded-sm h-7 w-8 cursor-pointer" />
        </div>
      </div>
    </label>
  )
}
