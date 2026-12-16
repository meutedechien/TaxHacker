"use client"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { fetchAsBase64 } from "@/lib/utils"
import { SettingsMap } from "@/models/settings"
import { Currency, User } from "@/prisma/client"
import { FileDown, FileText, Loader2, Receipt, Save, TextSelect, X } from "lucide-react"
import { addDays, format } from "date-fns"
import { formatCurrency } from "@/lib/utils"
import { useRouter } from "next/navigation"
import { startTransition, useMemo, useReducer, useState } from "react"
import {
  addNewTemplateAction,
  deleteTemplateAction,
  enregistrerDevisAction,
  modifierDevisAction,
  mettreAJourFactureAction,
  preparerPieceAction,
  lirePieceAction,
  carnetClientAction,
  generateInvoicePDF,
  saveInvoiceAsTransactionAction,
} from "../actions"
import defaultTemplates, { InvoiceTemplate, numeroParDefaut } from "../default-templates"
import { DevisEnregistre, InvoiceAppData } from "../page"
import { InvoiceFormAction, InvoiceFormData, InvoicePage } from "./invoice-page"
import { withQrBill } from "../qr-bill"

// ponytail: taux fixe ; à mettre dans les réglages si on veut le changer souvent
const TAUX_KM = 0.71 // CHF par km

const totalDe = (f: InvoiceFormData) => {
  const sous = f.items.reduce((s, i) => s + i.subtotal, 0)
  const taxes = f.additionalTaxes.reduce((s, t) => s + t.amount, 0)
  const frais = f.additionalFees.reduce((s, x) => s + x.amount, 0)
  return (f.taxIncluded ? sous : sous + taxes) + frais
}

function invoiceFormReducer(state: InvoiceFormData, action: InvoiceFormAction): InvoiceFormData {
  switch (action.type) {
    case "SET_FORM":
      return action.payload
    case "UPDATE_FIELD":
      return { ...state, [action.field]: action.value }
    case "ADD_ITEM":
      return {
        ...state,
        items: [
          ...state.items,
          { name: "", subtitle: "", showSubtitle: false, quantity: 1, unitPrice: 0, subtotal: 0 },
        ],
      }
    case "UPDATE_ITEM": {
      const items = [...state.items]
      items[action.index] = { ...items[action.index], [action.field]: action.value }
      if (action.field === "quantity" || action.field === "unitPrice") {
        items[action.index].subtotal = Number(items[action.index].quantity) * Number(items[action.index].unitPrice)
      }
      return { ...state, items }
    }
    case "ADD_KM":
      return {
        ...state,
        items: [
          ...state.items,
          {
            name: "Frais kilométriques",
            subtitle: "",
            showSubtitle: true,
            quantity: 0,
            unitPrice: TAUX_KM,
            subtotal: 0,
            unite: "km",
          },
        ],
      }
    case "REMOVE_ITEM":
      return { ...state, items: state.items.filter((_, i) => i !== action.index) }
    case "ADD_TAX":
      return { ...state, additionalTaxes: [...state.additionalTaxes, { name: "", rate: 0, amount: 0 }] }
    case "UPDATE_TAX": {
      const taxes = [...state.additionalTaxes]
      taxes[action.index] = { ...taxes[action.index], [action.field]: action.value }
      if (action.field === "rate") {
        const subtotal = state.items.reduce((sum, item) => sum + item.subtotal, 0)
        taxes[action.index].amount = (subtotal * Number(action.value)) / 100
      }
      return { ...state, additionalTaxes: taxes }
    }
    case "REMOVE_TAX":
      return { ...state, additionalTaxes: state.additionalTaxes.filter((_, i) => i !== action.index) }
    case "ADD_FEE":
      return { ...state, additionalFees: [...state.additionalFees, { name: "", amount: 0 }] }
    case "UPDATE_FEE": {
      const fees = [...state.additionalFees]
      fees[action.index] = { ...fees[action.index], [action.field]: action.value }
      return { ...state, additionalFees: fees }
    }
    case "REMOVE_FEE":
      return { ...state, additionalFees: state.additionalFees.filter((_, i) => i !== action.index) }
    default:
      return state
  }
}

export function InvoiceGenerator({
  user,
  settings,
  currencies,
  appData,
}: {
  user: User
  settings: SettingsMap
  currencies: Currency[]
  appData: InvoiceAppData | null
}) {
  const templates: InvoiceTemplate[] = useMemo(
    () => [...defaultTemplates(user, settings), ...(appData?.templates || [])],
    [user, settings, appData]
  )

  const [selectedTemplate, setSelectedTemplate] = useState<string>(templates[0].name)
  const [isTemplateDialogOpen, setIsTemplateDialogOpen] = useState(false)
  const [newTemplateName, setNewTemplateName] = useState("")
  const [formData, dispatch] = useReducer(invoiceFormReducer, templates[0].formData)
  const [isPdfLoading, setIsPdfLoading] = useState(false)
  const [isSavingTransaction, setIsSavingTransaction] = useState(false)
  const [sens, setSens] = useState<"recette" | "note_de_frais">("recette")
  const [devisId, setDevisId] = useState<string | null>(null) // devis rouvert depuis le registre
  const [factureId, setFactureId] = useState<string | null>(null) // facture rouverte : sa transaction
  const [message, setMessage] = useState("")
  const [ajoutPiece, setAjoutPiece] = useState(false)
  const [survolAnnexe, setSurvolAnnexe] = useState(false)
  const ajouterPieces = async (fichiers: File[]) => {
    if (!fichiers.length) return
    setAjoutPiece(true)
    const nouvelles = []
    for (const f of fichiers) {
      const fd = new FormData()
      fd.append("fichier", f)
      const r = await preparerPieceAction(fd)
      if ("erreur" in r) setMessage("✖ " + r.erreur)
      else nouvelles.push(r)
    }
    // lecture IA : fournisseur, date, total, résumé (sans IA : l'annexe reste, sans proposition)
    for (const p of nouvelles) {
      const l = await lirePieceAction(p.pages)
      if (!("erreur" in l)) Object.assign(p, l)
    }
    dispatch({ type: "UPDATE_FIELD", field: "pieces", value: [...(formData.pieces || []), ...nouvelles] })
    setAjoutPiece(false)
  }
  const ligneDepuisPiece = (i: number) => {
    const p = formData.pieces![i]
    const date = /^\d{4}-\d{2}-\d{2}$/.test(p.date || "") ? format(new Date(p.date!), "dd.MM.yyyy") : ""
    dispatch({
      type: "SET_FORM",
      payload: {
        ...formData,
        items: [
          ...formData.items.filter((it) => it.name || it.unitPrice),
          {
            name: `${p.fournisseur || "Achat"} (voir annexe ${i + 1})`,
            subtitle: [p.resume, date].filter(Boolean).join(" · "),
            showSubtitle: true,
            quantity: 1,
            unitPrice: p.total || 0,
            subtotal: p.total || 0,
          },
        ],
      },
    })
  }
  const [vue, setVue] = useState<"editeur" | "registre">("editeur")

  const router = useRouter()

  // Function to handle template selection
  const handleTemplateSelect = (templateName: string) => {
    const template = templates.find((t) => t.name === templateName)
    if (template) {
      setSelectedTemplate(templateName)
      setDevisId(null)
      setFactureId(null)
      setMessage("")
      dispatch({
        type: "SET_FORM",
        payload: { ...template.formData, invoiceNumber: template.formData.invoiceNumber || numeroParDefaut() },
      })
    }
  }

  const handleGeneratePDF = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsPdfLoading(true)

    try {
      if (formData.businessLogo) {
        formData.businessLogo = await fetchAsBase64(formData.businessLogo)
      }

      let withQr
      try {
        withQr = await withQrBill(formData)
      } catch (err) {
        alert((err as Error).message)
        return
      }
      const pdfBuffer = await generateInvoicePDF(withQr)

      // Create a blob from the buffer
      const blob = new Blob([pdfBuffer as BlobPart], { type: "application/pdf" })

      // Create a URL for the blob
      const url = URL.createObjectURL(blob)

      // Create a temporary link element
      const link = document.createElement("a")
      link.href = url
      // ex. facture-20261216-0834-CLS SA-entretien immeuble.pdf
      const morceau = (t: string, max: number) =>
        t
          .replace(/[\\/:*?"<>|\r\n]+/g, " ")
          .trim()
          .slice(0, max)
          .trim()
      link.download =
        [
          formData.devis ? "devis" : "facture",
          formData.invoiceNumber || "sans-numero",
          morceau(formData.billTo.split("\n")[0], 30),
          morceau(formData.objet || formData.items[0]?.name || "", 40),
        ]
          .filter(Boolean)
          .join("-") + ".pdf"

      // Append the link to the document, click it, and remove it
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      // Clean up the URL
      URL.revokeObjectURL(url)
    } catch (error) {
      console.error("Error generating PDF:", error)
      alert("Impossible de créer le PDF. Réessaie.")
    } finally {
      setIsPdfLoading(false)
    }
  }

  const handleSaveTemplate = async () => {
    if (!newTemplateName.trim()) {
      alert("Donne un nom au modèle")
      return
    }

    if (templates.some((t) => t.name === newTemplateName)) {
      alert("Un modèle porte déjà ce nom")
      return
    }

    try {
      const result = await addNewTemplateAction(user, {
        id: `tmpl_${Math.random().toString(36).substring(2, 15)}`,
        name: newTemplateName,
        formData: formData,
      })

      if (result.success) {
        setIsTemplateDialogOpen(false)
        setNewTemplateName("")
        router.refresh()
      } else {
        alert("Impossible d’enregistrer le modèle. Réessaie.")
      }
    } catch (error) {
      console.error("Error saving template:", error)
      alert("Impossible d’enregistrer le modèle. Réessaie.")
    }
  }

  const handleDeleteTemplate = async (templateId: string | undefined, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!templateId) return // Don't allow deleting default templates

    try {
      const result = await deleteTemplateAction(user, templateId)
      if (result.success) {
        router.refresh()
      }
    } catch (error) {
      console.error("Error deleting template:", error)
      alert("Impossible de supprimer le modèle. Réessaie.")
    }
  }

  // Accept optional event, prevent default only if present
  const handleSaveAsTransaction = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    setIsSavingTransaction(true)

    try {
      if (formData.businessLogo) {
        formData.businessLogo = await fetchAsBase64(formData.businessLogo)
      }

      let withQr
      try {
        withQr = await withQrBill(formData)
      } catch (err) {
        alert((err as Error).message)
        return
      }
      if (factureId) {
        const r = await mettreAJourFactureAction(factureId, withQr, sens)
        setMessage(r.success ? "✔ Facture mise à jour (transaction et PDF)" : "✖ " + r.error)
        if (r.success) router.refresh()
        return
      }
      const result = await saveInvoiceAsTransactionAction(withQr, false, sens)
      if (result.success && sens === "recette") await carnetClientAction(formData.billTo)
      if (result.success && result.data?.id) {
        console.log("SUCCESS! REDIRECTING TO TRANSACTION", result.data?.id)
        startTransition(() => {
          router.push(`/transactions/${result.data?.id}`)
        })
      } else {
        alert(result.error || "Impossible de l’enregistrer comme transaction")
      }
    } catch (error) {
      console.error("Error saving as transaction:", error)
      alert("Impossible de l’enregistrer comme transaction. Réessaie.")
    } finally {
      setIsSavingTransaction(false)
    }
  }

  const enregistrerDevis = async () => {
    setIsSavingTransaction(true)
    const id = devisId || `devis_${Date.now().toString(36)}`
    await carnetClientAction(formData.billTo)
    await enregistrerDevisAction({
      id,
      numero: formData.invoiceNumber,
      client: (formData.billTo.split("\n")[0] || "—") + (formData.objet ? " · " + formData.objet : ""),
      date: formData.date,
      total: totalDe(formData),
      formData,
    })
    setDevisId(id)
    setIsSavingTransaction(false)
    setMessage("✔ Devis enregistré dans le registre")
    router.refresh()
  }

  const ouvrirFacture = (f: DevisEnregistre) => {
    setSelectedTemplate("Par défaut")
    setVue("editeur")
    setDevisId(null)
    setFactureId(f.id)
    setSens(f.sens || "recette")
    setMessage("")
    dispatch({ type: "SET_FORM", payload: f.formData })
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const ouvrirDevis = (d: DevisEnregistre) => {
    setSelectedTemplate("Devis")
    setVue("editeur")
    setDevisId(d.id)
    setFactureId(null)
    setMessage("")
    dispatch({ type: "SET_FORM", payload: d.formData })
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  // le devis devient une facture : mêmes client et lignes, numéro, échéance, banque et QR-facture de la facture
  const transformerEnFacture = async (d: DevisEnregistre) => {
    const facture = templates[0].formData
    dispatch({
      type: "SET_FORM",
      payload: {
        ...d.formData,
        devis: false,
        title: facture.title,
        invoiceNumber: numeroParDefaut(),
        date: format(new Date(), "yyyy-MM-dd"),
        dueDate: format(addDays(new Date(), 30), "yyyy-MM-dd"),
        companyDetailsLabel: facture.companyDetailsLabel,
        billToLabel: facture.billToLabel,
        dueDateLabel: facture.dueDateLabel,
        bankDetails: facture.bankDetails,
        qrBill: undefined,
        notes: `Selon devis n° ${d.numero} du ${format(new Date(d.date), "dd.MM.yyyy")}.`,
      },
    })
    setSelectedTemplate(templates[0].name)
    setVue("editeur")
    setDevisId(null)
    setFactureId(null)
    setSens("recette")
    setMessage(`Facture créée depuis le devis ${d.numero} : vérifie, puis télécharge ou enregistre-la.`)
    await modifierDevisAction(d.id, { facture: format(new Date(), "yyyy-MM-dd") })
    router.refresh()
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Choix : facture, devis ou registre */}
      <div className="flex flex-wrap gap-2 pt-4">
        {[
          { cle: "Par défaut", label: "📄 Créer une facture" },
          { cle: "Devis", label: "📝 Créer un devis" },
        ].map((b) => {
          const actif = vue === "editeur" && selectedTemplate === b.cle && !devisId && !factureId
          return (
            <Button
              key={b.cle}
              size="lg"
              variant={actif ? "default" : "outline"}
              className="text-base"
              onClick={() => {
                setVue("editeur")
                handleTemplateSelect(b.cle)
              }}
            >
              {actif && "✔ "}
              {b.label}
            </Button>
          )
        })}
        <Button
          size="lg"
          variant={vue === "registre" ? "default" : "outline"}
          className="text-base"
          onClick={() => setVue("registre")}
        >
          {vue === "registre" && "✔ "}📋 Registre ({appData?.factures?.length || 0} factures ·{" "}
          {appData?.devis?.length || 0} devis)
        </Button>
      </div>

      {/* Mes modèles */}
      {vue === "editeur" && templates.some((t) => t.id) && (
        <div className="flex overflow-x-auto gap-2 items-center">
          <span className="text-sm text-muted-foreground">Mes modèles :</span>
          {templates
            .filter((t) => t.id)
            .map((template) => (
              <div key={template.name} className="relative group">
                <Button
                  variant={selectedTemplate === template.name ? "default" : "outline"}
                  className={`
                  whitespace-nowrap p-4
                  ${selectedTemplate === template.name ? "bg-black hover:bg-gray-900" : "border-gray-300 text-gray-700 hover:bg-gray-100"}
                `}
                  onClick={() => handleTemplateSelect(template.name)}
                >
                  {template.name}
                </Button>
                {template.id && (
                  <Button
                    variant="destructive"
                    size="icon"
                    className="absolute -top-2 -right-2 h-5 w-5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={(e) => handleDeleteTemplate(template.id, e)}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                )}
              </div>
            ))}
        </div>
      )}

      {vue === "editeur" && (
        <div className="flex flex-row flex-wrap justify-start items-start gap-4">
          <div className="flex flex-col">
            <InvoicePage invoiceData={formData} dispatch={dispatch} currencies={currencies} />
            {(formData.pieces || []).map((p, i) =>
              p.pages.map((src, j) => (
                <div
                  key={`${i}-${j}`}
                  id={j === 0 ? `annexe-${i + 1}` : undefined}
                  className="mb-8 w-full max-w-[794px] bg-white p-8 shadow-lg sm:w-[794px]"
                >
                  <p className="mb-2 text-xs text-gray-500">
                    Annexe {i + 1}
                    {p.pages.length > 1 ? ` (${j + 1}/${p.pages.length})` : ""} · {p.nom}
                  </p>
                  {/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
                  <img src={src} alt={`Annexe ${i + 1}`} className="mx-auto max-h-[1000px] object-contain" />
                </div>
              ))
            )}
          </div>

          {/* Generate PDF Button */}
          <div className="flex flex-col gap-4">
            <Button onClick={handleGeneratePDF} disabled={isPdfLoading}>
              {isPdfLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Génération…
                </>
              ) : (
                <>
                  <FileDown className="mr-2" />
                  Télécharger le PDF
                </>
              )}
            </Button>
            <div className="flex w-56 flex-col gap-1 rounded-md border p-3 text-sm">
              <span className="font-medium">📇 Carnet d’adresses</span>
              {(appData?.clients || []).length === 0 && (
                <span className="text-xs text-muted-foreground">Vide. Les adresses s’ajoutent à l’enregistrement.</span>
              )}
              {(appData?.clients || []).map((c) => {
                const choisi = c === formData.billTo.trim()
                return (
                  <span key={c} className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      title={c}
                      className={`truncate text-left hover:underline ${choisi ? "font-semibold" : ""}`}
                      onClick={() => dispatch({ type: "UPDATE_FIELD", field: "billTo", value: c })}
                    >
                      {choisi ? "✔ " : "› "}
                      {c.split("\n")[0]}
                    </button>
                    <button
                      type="button"
                      title="Retirer du carnet"
                      className="text-muted-foreground hover:text-foreground"
                      onClick={async () => {
                        if (!confirm(`Retirer « ${c.split("\n")[0]} » du carnet ?`)) return
                        await carnetClientAction(c, true)
                        router.refresh()
                      }}
                    >
                      ✖
                    </button>
                  </span>
                )
              })}
              {formData.billTo.trim() && !(appData?.clients || []).includes(formData.billTo.trim()) && (
                <button
                  type="button"
                  className="mt-1 text-left text-muted-foreground underline"
                  onClick={async () => {
                    await carnetClientAction(formData.billTo)
                    router.refresh()
                  }}
                >
                  + Enregistrer « {formData.billTo.split("\n")[0]} »
                </button>
              )}
            </div>
            <div
              data-depot
              className={`flex w-56 flex-col gap-1 rounded-md border p-3 text-sm ${survolAnnexe ? "border-2 border-dashed border-primary bg-primary/10" : ""}`}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes("Files")) return
                e.preventDefault()
                setSurvolAnnexe(true)
              }}
              onDragLeave={() => setSurvolAnnexe(false)}
              onDrop={(e) => {
                e.preventDefault()
                setSurvolAnnexe(false)
                ajouterPieces(Array.from(e.dataTransfer.files))
              }}
            >
              <span className="font-medium">📎 Annexes (pages après la facture)</span>
              {(formData.pieces || []).map((p, i) => (
                <span key={i} className="flex flex-col gap-1 border-t pt-1">
                  <span className="flex items-center justify-between gap-2">
                    <a href={`#annexe-${i + 1}`} className="truncate hover:underline" title="Voir l’annexe">
                      {i + 1}. {p.nom} ({p.pages.length} p.)
                    </a>
                    <button
                      type="button"
                      title="Retirer cette annexe"
                      onClick={() =>
                        dispatch({
                          type: "UPDATE_FIELD",
                          field: "pieces",
                          value: formData.pieces!.filter((_, k) => k !== i),
                        })
                      }
                    >
                      ✖
                    </button>
                  </span>
                  {p.fournisseur && (
                    <span className="text-xs text-muted-foreground">
                      {p.fournisseur} · {p.total?.toFixed(2)}
                      {p.resume ? ` · ${p.resume}` : ""}
                    </span>
                  )}
                  <button type="button" className="text-left text-xs underline" onClick={() => ligneDepuisPiece(i)}>
                    + En faire une ligne de la facture
                  </button>
                </span>
              ))}
              <label className="cursor-pointer text-muted-foreground underline">
                {ajoutPiece ? "Préparation et lecture…" : "+ Joindre (ou glisser ici) un ticket ou un PDF"}
                <input
                  type="file"
                  multiple
                  accept="application/pdf,image/*"
                  className="hidden"
                  disabled={ajoutPiece}
                  onChange={(e) => {
                    const fichiers = Array.from(e.target.files || [])
                    e.target.value = ""
                    ajouterPieces(fichiers)
                  }}
                />
              </label>
            </div>
            <Button variant="secondary" onClick={() => setIsTemplateDialogOpen(true)}>
              <TextSelect />
              Créer un modèle
            </Button>
            {formData.devis ? (
              <Button variant="secondary" onClick={enregistrerDevis} disabled={isSavingTransaction}>
                <FileText className="mr-2" />
                {devisId ? "Mettre à jour le devis" : "Enregistrer le devis"}
              </Button>
            ) : (
              <div className="flex flex-col gap-2 rounded-md border p-3 text-sm">
                <span className="font-medium">Enregistrer comme transaction :</span>
                <label className="flex items-center gap-2">
                  <input type="radio" checked={sens === "recette"} onChange={() => setSens("recette")} />▼ Facture à un
                  client (recette)
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" checked={sens === "note_de_frais"} onChange={() => setSens("note_de_frais")} />▲
                  Note de frais à l’association (à rembourser)
                </label>
                <Button variant="secondary" onClick={handleSaveAsTransaction} disabled={isSavingTransaction}>
                  {isSavingTransaction ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Enregistrement…
                    </>
                  ) : (
                    <>
                      <Save className="mr-2" />
                      {factureId ? "Mettre à jour la facture" : "Enregistrer"}
                    </>
                  )}
                </Button>
              </div>
            )}
            {message && <p className="max-w-56 text-sm text-muted-foreground">{message}</p>}
          </div>
        </div>
      )}

      {/* Registre des factures */}
      {vue === "registre" && (
        <section className="flex flex-col gap-2">
          <h3 className="text-lg font-semibold">Factures</h3>
          {!appData?.factures?.length ? (
            <p className="text-sm text-muted-foreground">
              Aucune facture enregistrée ici (celles d’avant cette mise à jour n’y sont pas).
            </p>
          ) : (
            <table className="w-full max-w-4xl text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="p-2">N°</th>
                  <th className="p-2">Client</th>
                  <th className="p-2">Date</th>
                  <th className="p-2 text-right">Total</th>
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {appData.factures.map((f) => (
                  <tr key={f.id} className={`border-t ${factureId === f.id ? "bg-muted" : ""}`}>
                    <td className="p-2 font-medium">
                      {f.sens === "note_de_frais" ? "▲ " : "▼ "}
                      {f.numero}
                    </td>
                    <td className="p-2">{f.client}</td>
                    <td className="p-2">{format(new Date(f.date), "dd.MM.yyyy")}</td>
                    <td className="p-2 text-right">{formatCurrency(f.total * 100, f.formData.currency)}</td>
                    <td className="p-2">
                      <span className="flex flex-wrap justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => ouvrirFacture(f)}>
                          Ouvrir et modifier
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => router.push(`/transactions/${f.id}`)}>
                          › Transaction
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Retirer du registre (la transaction reste)"
                          onClick={async () => {
                            if (!confirm(`Retirer la facture ${f.numero} du registre ? La transaction reste.`)) return
                            await modifierDevisAction(f.id, { supprimer: true }, "factures")
                            router.refresh()
                          }}
                        >
                          <X />
                        </Button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {/* Registre des devis */}
      {vue === "registre" && (
        <section className="flex flex-col gap-2">
          <h3 className="text-lg font-semibold">Devis</h3>
          {!appData?.devis?.length ? (
            <p className="text-sm text-muted-foreground">
              Aucun devis enregistré. Clique « 📝 Créer un devis », puis « Enregistrer le devis ».
            </p>
          ) : (
            <table className="w-full max-w-4xl text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="p-2">N°</th>
                  <th className="p-2">Client</th>
                  <th className="p-2">Date</th>
                  <th className="p-2 text-right">Total</th>
                  <th className="p-2">État</th>
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {appData.devis.map((d) => (
                  <tr key={d.id} className={`border-t ${devisId === d.id ? "bg-muted" : ""}`}>
                    <td className="p-2 font-medium">{d.numero}</td>
                    <td className="p-2">{d.client}</td>
                    <td className="p-2">{format(new Date(d.date), "dd.MM.yyyy")}</td>
                    <td className="p-2 text-right">{formatCurrency(d.total * 100, d.formData.currency)}</td>
                    <td className="p-2">
                      {d.facture ? `✔ facturé le ${format(new Date(d.facture), "dd.MM.yyyy")}` : "○ en attente"}
                    </td>
                    <td className="p-2">
                      <span className="flex flex-wrap justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => ouvrirDevis(d)}>
                          Ouvrir
                        </Button>
                        <Button size="sm" onClick={() => transformerEnFacture(d)}>
                          <Receipt /> Transformer en facture
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Supprimer ce devis"
                          onClick={async () => {
                            if (!confirm(`Supprimer le devis ${d.numero} du registre ?`)) return
                            await modifierDevisAction(d.id, { supprimer: true })
                            router.refresh()
                          }}
                        >
                          <X />
                        </Button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {/* New Template Dialog */}
      <Dialog open={isTemplateDialogOpen} onOpenChange={setIsTemplateDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enregistrer comme modèle</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <input
              type="text"
              value={newTemplateName}
              onChange={(e) => setNewTemplateName(e.target.value)}
              placeholder="Nom du modèle"
              className="w-full px-3 py-2 border rounded-md"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsTemplateDialogOpen(false)}>
              Annuler
            </Button>
            <Button onClick={handleSaveTemplate}>Enregistrer le modèle</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
