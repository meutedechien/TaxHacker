"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Check, Edit, Trash2 } from "lucide-react"
import { useOptimistic, useState } from "react"
import { IconPicker, IconifyIcon } from "@/components/settings/icon-picker"
import { PICTO_SENS, sensCompte } from "@/lib/compte"

interface CrudColumn<T> {
  key: keyof T
  label: string
  type?: "text" | "number" | "checkbox" | "select" | "color" | "icon"
  options?: string[]
  defaultValue?: string | boolean
  editable?: boolean
}

interface CrudProps<T> {
  items: T[]
  columns: CrudColumn<T>[]
  onDelete: (id: string) => Promise<{ success: boolean; error?: string }>
  onAdd: (data: Partial<T>) => Promise<{ success: boolean; error?: string }>
  onEdit?: (id: string, data: Partial<T>) => Promise<{ success: boolean; error?: string }>
}

export function CrudTable<T extends Record<string, unknown>>({
  items,
  columns,
  onDelete,
  onAdd,
  onEdit,
}: CrudProps<T>) {
  const [isAdding, setIsAdding] = useState(false)
  // lignes en cours de modification (une seule, ou toutes avec « Tout modifier »)
  const [edits, setEdits] = useState<Record<string, Partial<T>>>({})
  const [enregistrement, setEnregistrement] = useState(false)
  const idOf = (item: T) => (item.code || item.id) as string
  const [newItem, setNewItem] = useState<Partial<T>>(itemDefaults(columns))
  const [optimisticItems, _addOptimisticItem] = useOptimistic(items, (state, newItem: T) => [...state, newItem])

  const FormCell = (item: T, column: CrudColumn<T>) => {
    if (column.type === "icon") {
      return <IconifyIcon icon={item[column.key] as string} color={item.color as string} />
    }
    if (column.type === "checkbox") {
      return item[column.key] ? <Check /> : ""
    }
    if (column.type === "color" || column.key === "color") {
      const value = (item[column.key] as string) || ""
      return (
        <div className="flex items-center gap-2">
          <span className="w-4 h-4 rounded-full border" style={{ backgroundColor: value || "#ffffff" }} />
          <span>{value}</span>
        </div>
      )
    }
    if (column.key === "compte") {
      const sens = sensCompte(item.compte)
      return (
        <span className="flex items-center gap-1.5">
          {item.compte as string}
          {sens && <IconifyIcon icon={PICTO_SENS[sens].icon} color={PICTO_SENS[sens].color} />}
        </span>
      )
    }
    return item[column.key] as React.ReactNode
  }

  const EditFormCell = (item: T, column: CrudColumn<T>) => {
    const id = idOf(item)
    const editingItem = edits[id] ?? item
    const setEditingItem = (v: Partial<T>) => setEdits((s) => ({ ...s, [id]: v }))
    if (column.type === "icon") {
      return (
        <IconPicker
          value={editingItem[column.key] as string}
          color={editingItem.color as string}
          suggestion={editingItem.name as string}
          onChange={(v) => setEditingItem({ ...editingItem, [column.key]: v })}
        />
      )
    }
    if (column.type === "checkbox") {
      return (
        <input
          type="checkbox"
          checked={Boolean(editingItem[column.key])}
          aria-label={String(column.label)}
          onChange={(e) =>
            setEditingItem({
              ...editingItem,
              [column.key]: e.target.checked,
            })
          }
        />
      )
    } else if (column.type === "select") {
      return (
        <select
          value={editingItem[column.key] as string}
          className="p-2 rounded-md border bg-transparent"
          aria-label={String(column.label)}
          onChange={(e) =>
            setEditingItem({
              ...editingItem,
              [column.key]: e.target.value,
            })
          }
        >
          {column.options?.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      )
    } else if (column.type === "color" || column.key === "color") {
      return (
        <div className="flex items-center gap-2">
          <div className="relative">
            <span
              className="block h-4 w-4 rounded-full border"
              style={{ backgroundColor: (editingItem[column.key] as string) || "#000" }}
            />
            <input
              type="color"
              className="absolute inset-0 h-4 w-4 opacity-0 cursor-pointer"
              value={(editingItem[column.key] as string) || "#000"}
              onChange={(e) =>
                setEditingItem({
                  ...editingItem,
                  [column.key]: e.target.value,
                })
              }
            />
          </div>
          <Input
            type="text"
            value={(editingItem[column.key] as string) || ""}
            aria-label={String(column.label)}
            onChange={(e) =>
              setEditingItem({
                ...editingItem,
                [column.key]: e.target.value,
              })
            }
            placeholder="#FFFFFF"
          />
        </div>
      )
    }

    return (
      <Input
        type="text"
        value={(editingItem[column.key] as string) || ""}
        aria-label={String(column.label)}
        onChange={(e) =>
          setEditingItem({
            ...editingItem,
            [column.key]: e.target.value,
          })
        }
      />
    )
  }

  const AddFormCell = (column: CrudColumn<T>) => {
    if (column.type === "icon") {
      return (
        <IconPicker
          value={newItem[column.key] as string}
          color={newItem.color as string}
          suggestion={newItem.name as string}
          onChange={(v) => setNewItem({ ...newItem, [column.key]: v })}
        />
      )
    }
    if (column.type === "checkbox") {
      return (
        <input
          type="checkbox"
          checked={Boolean(newItem[column.key] || column.defaultValue)}
          aria-label={String(column.label)}
          onChange={(e) =>
            setNewItem({
              ...newItem,
              [column.key]: e.target.checked,
            })
          }
        />
      )
    } else if (column.type === "select") {
      return (
        <select
          value={String(newItem[column.key] || column.defaultValue || "")}
          className="p-2 rounded-md border bg-transparent"
          aria-label={String(column.label)}
          onChange={(e) =>
            setNewItem({
              ...newItem,
              [column.key]: e.target.value,
            })
          }
        >
          {column.options?.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      )
    } else if (column.type === "color" || column.key === "color") {
      return (
        <div className="flex items-center gap-2">
          <div className="relative">
            <span
              className="block h-4 w-4 rounded-full border"
              style={{ backgroundColor: String(newItem[column.key] || column.defaultValue || "#000") }}
            />
            <input
              type="color"
              className="absolute inset-0 h-4 w-4 opacity-0 cursor-pointer"
              value={String(newItem[column.key] || column.defaultValue || "#000")}
              onChange={(e) =>
                setNewItem({
                  ...newItem,
                  [column.key]: e.target.value,
                })
              }
            />
          </div>
          <Input
            type="text"
            value={String(newItem[column.key] || column.defaultValue || "")}
            aria-label={String(column.label)}
            onChange={(e) =>
              setNewItem({
                ...newItem,
                [column.key]: e.target.value,
              })
            }
            placeholder="#FFFFFF"
          />
        </div>
      )
    }
    return (
      <Input
        type={column.type || "text"}
        value={String(newItem[column.key] || column.defaultValue || "")}
        aria-label={String(column.label)}
        onChange={(e) =>
          setNewItem({
            ...newItem,
            [column.key]: e.target.value,
          })
        }
      />
    )
  }

  const handleAdd = async () => {
    try {
      const result = await onAdd(newItem)
      if (result.success) {
        setIsAdding(false)
        setNewItem(itemDefaults(columns))
      } else {
        alert(result.error)
      }
    } catch (error) {
      console.error("Failed to add item:", error)
    }
  }

  const arreter = (id: string) =>
    setEdits((s) => {
      const { [id]: _, ...reste } = s
      return reste
    })

  const handleEdit = async (id: string) => {
    if (!onEdit) return
    try {
      const result = await onEdit(id, edits[id])
      if (result.success) arreter(id)
      else alert(result.error)
    } catch (error) {
      console.error("Failed to edit item:", error)
    }
  }

  const startEditing = (item: T) => setEdits((s) => ({ ...s, [idOf(item)]: item }))
  const enEdition = Object.keys(edits).length
  const toutModifier = () => {
    setIsAdding(false)
    setEdits(Object.fromEntries(items.map((i) => [idOf(i), i])))
  }
  // enregistre seulement les lignes réellement changées
  const toutEnregistrer = async () => {
    if (!onEdit) return
    setEnregistrement(true)
    const erreurs: string[] = []
    for (const item of items) {
      const e = edits[idOf(item)]
      if (!e || !columns.some((c) => c.editable && (e[c.key] ?? "") !== (item[c.key] ?? ""))) continue
      const r = await onEdit(idOf(item), e)
      if (!r.success) erreurs.push(`${String(item.name || idOf(item))} : ${r.error}`)
    }
    setEnregistrement(false)
    if (erreurs.length) alert(erreurs.join("\n"))
    else setEdits({})
  }

  const handleDelete = async (id: string) => {
    try {
      const result = await onDelete(id)
      if (!result.success) {
        alert(result.error)
      }
    } catch (error) {
      console.error("Failed to delete item:", error)
    }
  }

  return (
    <div className="space-y-4">
      {onEdit && items.length > 1 && (
        <div className="flex justify-end gap-2">
          {enEdition > 1 ? (
            <>
              <Button onClick={toutEnregistrer} disabled={enregistrement}>
                {enregistrement ? "Enregistrement…" : "Tout enregistrer"}
              </Button>
              <Button variant="outline" onClick={() => setEdits({})} disabled={enregistrement}>
                Tout annuler
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={toutModifier}>
              <Edit /> Tout modifier
            </Button>
          )}
        </div>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead key={String(column.key)}>{column.label}</TableHead>
            ))}
            <TableHead className="w-[100px]">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {optimisticItems.map((item, index) => (
            <TableRow key={index}>
              {columns.map((column) => (
                <TableCell key={String(column.key)} className="first:font-semibold">
                  {edits[idOf(item)] && column.editable ? EditFormCell(item, column) : FormCell(item, column)}
                </TableCell>
              ))}
              <TableCell>
                <div className="flex gap-2">
                  {edits[idOf(item)] ? (
                    <>
                      <Button
                        size="sm"
                        onClick={() => handleEdit((item.code || item.id) as string)}
                        aria-label="Enregistrer"
                      >
                        Enregistrer
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => arreter(idOf(item))}
                        aria-label="Annuler la modification"
                      >
                        Annuler
                      </Button>
                    </>
                  ) : (
                    <>
                      {onEdit && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            startEditing(item)
                            setIsAdding(false)
                          }}
                          aria-label={`Edit ${String(item.name || item.code || "item")}`}
                        >
                          <Edit />
                        </Button>
                      )}
                      {item.isDeletable && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete((item.code || item.id) as string)}
                          aria-label={`Delete ${String(item.name || item.code || "item")}`}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
          {isAdding && (
            <TableRow>
              {columns.map((column) => (
                <TableCell key={String(column.key)} className="first:font-semibold">
                  {column.editable && AddFormCell(column)}
                </TableCell>
              ))}
              <TableCell>
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleAdd} aria-label="Enregistrer l’élément">
                    Enregistrer
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setIsAdding(false)} aria-label="Annuler l’ajout">
                    Annuler
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      {!isAdding && (
        <Button
          onClick={() => {
            setIsAdding(true)
            setEdits({})
          }}
          aria-label="Ajouter un élément"
        >
          Ajouter
        </Button>
      )}
    </div>
  )
}
function itemDefaults<T>(columns: CrudColumn<T>[]) {
  return columns.reduce((acc, column) => {
    acc[column.key] = column.defaultValue as T[keyof T]
    return acc
  }, {} as Partial<T>)
}
