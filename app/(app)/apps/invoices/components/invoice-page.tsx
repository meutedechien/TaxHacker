import { FormSelectCurrency } from "@/components/forms/select-currency"
import { FormAvatar, FormInput, FormTextarea } from "@/components/forms/simple"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/utils"
import { qrBillProblem } from "../qr-bill"
import { Currency } from "@/prisma/client"
import { X } from "lucide-react"
import { InputHTMLAttributes, memo, useCallback, useMemo } from "react"

export interface InvoiceItem {
  name: string
  subtitle: string
  showSubtitle: boolean
  quantity: number
  unitPrice: number
  subtotal: number
  unite?: string // « km » pour les frais kilométriques
}

export interface AdditionalTax {
  name: string
  rate: number
  amount: number
}

export interface AdditionalFee {
  name: string
  amount: number
}

export interface InvoiceFormData {
  title: string
  devis?: boolean // devis : pas de QR-facture, pas de banque, enregistré au registre des devis
  businessLogo: string | null
  invoiceNumber: string
  pieces?: { nom: string; pages: string[] }[] // annexes (tickets, PDF) : une image JPEG par page, après la facture
  contact?: string // nom, e-mail… à droite sous le logo
  objet?: string // titre du devis ou de la facture (nom du projet), sous le numéro
  date: string
  dueDate: string
  currency: string
  companyDetails: string
  companyDetailsLabel: string
  billTo: string
  billToLabel: string
  items: InvoiceItem[]
  taxIncluded: boolean
  additionalTaxes: AdditionalTax[]
  additionalFees: AdditionalFee[]
  notes: string
  bankDetails: string
  // QR-facture suisse en bas de la facture (undefined = oui)
  qrBill?: boolean
  // image du bulletin, calculée juste avant de créer le PDF
  qrBillImage?: string | null
  issueDateLabel: string
  dueDateLabel: string
  itemLabel: string
  quantityLabel: string
  unitPriceLabel: string
  subtotalLabel: string
  summarySubtotalLabel: string
  summaryTotalLabel: string
}

export type InvoiceFormAction =
  | { type: "SET_FORM"; payload: InvoiceFormData }
  | { type: "UPDATE_FIELD"; field: string; value: string | number | boolean | null | InvoiceFormData["pieces"] }
  | { type: "ADD_ITEM" }
  | { type: "ADD_KM" }
  | { type: "UPDATE_ITEM"; index: number; field: string; value: string | number | boolean }
  | { type: "REMOVE_ITEM"; index: number }
  | { type: "ADD_TAX" }
  | { type: "UPDATE_TAX"; index: number; field: string; value: string | number }
  | { type: "REMOVE_TAX"; index: number }
  | { type: "ADD_FEE" }
  | { type: "UPDATE_FEE"; index: number; field: string; value: string | number }
  | { type: "REMOVE_FEE"; index: number }
  | { type: "UPDATE_SETTING"; field: string; value: string }

interface InvoicePageProps {
  invoiceData: InvoiceFormData
  dispatch: React.Dispatch<InvoiceFormAction>
  currencies: Currency[]
  clients?: string[]
  onOublierClient?: (texte: string) => void
}

// Memoized row for invoice items
const ItemRow = memo(function ItemRow({
  item,
  index,
  onChange,
  onRemove,
  currency,
}: {
  item: InvoiceItem
  index: number
  onChange: (index: number, field: keyof InvoiceItem, value: string | number | boolean) => void
  onRemove: (index: number) => void
  currency: string
}) {
  return (
    <div className="flex flex-col sm:flex-row items-start py-3 px-4 bg-white hover:bg-gray-50">
      {/* Mobile view label (visible only on small screens) */}
      <div className="flex justify-between sm:hidden mb-2">
        <span className="text-xs font-medium text-gray-500 uppercase">Article</span>
        <Button variant="destructive" className="rounded-full p-1 h-5 w-5" onClick={() => onRemove(index)}>
          <X />
        </Button>
      </div>

      {/* Item name and subtitle */}
      <div className="flex-1 sm:px-0">
        <div className="flex flex-col">
          <FormInput
            type="text"
            value={item.name}
            onChange={(e) => onChange(index, "name", e.target.value)}
            className="w-full min-w-0 font-semibold"
            placeholder="Nom de l’article"
            required
          />
          <div>
            {!item.showSubtitle ? (
              <button
                type="button"
                className="text-xs text-gray-400 hover:text-gray-800 mt-1 ml-1"
                onClick={() => onChange(index, "showSubtitle", true)}
              >
                + Ajouter des compléments
              </button>
            ) : (
              <FormTextarea
                rows={1}
                value={item.subtitle}
                onChange={(e) => onChange(index, "subtitle", e.target.value)}
                className="mt-1 min-h-0 w-full py-1 text-xs text-muted-foreground md:text-xs"
                placeholder={
                  item.unite === "km"
                    ? "Date, départ → destination (facultatif)"
                    : "Compléments (facultatif) — Entrée = nouvelle ligne"
                }
              />
            )}
          </div>
        </div>
      </div>

      {/* Mobile labels for small screens */}
      <div className="grid grid-cols-3 gap-2 mt-2 sm:hidden">
        <div className="text-xs font-medium text-gray-500 uppercase">Quantité</div>
        <div className="text-xs font-medium text-gray-500 uppercase">Prix unitaire</div>
        <div className="text-xs font-medium text-gray-500 uppercase">Sous-total</div>
      </div>

      {/* Quantity, Unit Price, Subtotal, and Remove button */}
      <div className="grid grid-cols-3 sm:flex gap-2 mt-1 sm:mt-0">
        <div className="sm:w-20 sm:px-4">
          <FormInput
            type="number"
            min="0"
            step={item.unite ? "0.1" : "1"}
            value={item.quantity}
            onChange={(e) => onChange(index, "quantity", Number(e.target.value))}
            className="w-full text-right"
            required
          />
          {item.unite && <span className="block text-right text-xs text-muted-foreground">{item.unite}</span>}
        </div>
        <div className="sm:w-28 sm:px-4">
          <FormInput
            type="number"
            step="0.01"
            value={item.unitPrice}
            onChange={(e) => onChange(index, "unitPrice", Number(e.target.value))}
            className="w-full text-right"
            required
          />
        </div>
        <div className="sm:w-28 sm:px-4 flex items-center justify-end">
          <span className="text-sm text-right">{formatCurrency(item.subtotal * 100, currency)}</span>
        </div>
        <div className="hidden sm:flex sm:w-10 sm:px-2 items-center justify-center">
          <Button variant="destructive" className="rounded-full p-1 h-5 w-5" onClick={() => onRemove(index)}>
            <X />
          </Button>
        </div>
      </div>
    </div>
  )
})

// Memoized row for additional taxes
const TaxRow = memo(function TaxRow({
  tax,
  index,
  onChange,
  onRemove,
  currency,
}: {
  tax: AdditionalTax
  index: number
  onChange: (index: number, field: keyof AdditionalTax, value: string | number) => void
  onRemove: (index: number) => void
  currency: string
}) {
  return (
    <div className="flex justify-between items-center">
      <div className="w-full flex flex-row gap-2 items-center">
        <Button variant="destructive" className="rounded-full p-1 h-5 w-5" onClick={() => onRemove(index)}>
          <X />
        </Button>
        <FormInput
          type="text"
          value={tax.name}
          onChange={(e) => onChange(index, "name", e.target.value)}
          placeholder="Nom de la taxe"
        />
        <FormInput
          type="number"
          max="100"
          value={tax.rate}
          onChange={(e) => onChange(index, "rate", Number(e.target.value))}
          className="w-12 text-right"
        />
        <span className="text-sm text-gray-600">%</span>
        <span className="text-sm text-nowrap">{formatCurrency(tax.amount * 100, currency)}</span>
      </div>
    </div>
  )
})

// Memoized row for additional fees
const FeeRow = memo(function FeeRow({
  fee,
  index,
  onChange,
  onRemove,
  currency,
}: {
  fee: AdditionalFee
  index: number
  onChange: (index: number, field: keyof AdditionalFee, value: string | number) => void
  onRemove: (index: number) => void
  currency: string
}) {
  return (
    <div className="w-full flex justify-between items-center">
      <div className="w-full flex flex-row gap-2 items-center justify-between">
        <Button variant="destructive" className="rounded-full p-1 h-5 w-5" onClick={() => onRemove(index)}>
          <X />
        </Button>
        <FormInput
          type="text"
          value={fee.name}
          onChange={(e) => onChange(index, "name", e.target.value)}
          placeholder="Nom des frais ou de la remise"
        />
        <FormInput
          type="number"
          step="0.01"
          value={fee.amount}
          onChange={(e) => onChange(index, "amount", Number(e.target.value))}
          className="w-16 text-right"
        />
        <span className="text-sm text-nowrap">{formatCurrency(fee.amount * 100, currency)}</span>
      </div>
    </div>
  )
})

export function InvoicePage({ invoiceData, dispatch, currencies, clients = [], onOublierClient }: InvoicePageProps) {
  const addItem = useCallback(() => dispatch({ type: "ADD_ITEM" }), [dispatch])
  const removeItem = useCallback((index: number) => dispatch({ type: "REMOVE_ITEM", index }), [dispatch])
  const updateItem = useCallback(
    (index: number, field: keyof InvoiceItem, value: string | number | boolean) =>
      dispatch({ type: "UPDATE_ITEM", index, field, value }),
    [dispatch]
  )

  const addAdditionalTax = useCallback(() => dispatch({ type: "ADD_TAX" }), [dispatch])
  const removeAdditionalTax = useCallback((index: number) => dispatch({ type: "REMOVE_TAX", index }), [dispatch])
  const updateAdditionalTax = useCallback(
    (index: number, field: keyof AdditionalTax, value: string | number) =>
      dispatch({ type: "UPDATE_TAX", index, field, value }),
    [dispatch]
  )

  const addAdditionalFee = useCallback(() => dispatch({ type: "ADD_FEE" }), [dispatch])
  const removeAdditionalFee = useCallback((index: number) => dispatch({ type: "REMOVE_FEE", index }), [dispatch])
  const updateAdditionalFee = useCallback(
    (index: number, field: keyof AdditionalFee, value: string | number) =>
      dispatch({ type: "UPDATE_FEE", index, field, value }),
    [dispatch]
  )

  const subtotal = useMemo(() => invoiceData.items.reduce((sum, item) => sum + item.subtotal, 0), [invoiceData.items])
  const taxes = useMemo(
    () => invoiceData.additionalTaxes.reduce((sum, tax) => sum + tax.amount, 0),
    [invoiceData.additionalTaxes]
  )
  const fees = useMemo(
    () => invoiceData.additionalFees.reduce((sum, fee) => sum + fee.amount, 0),
    [invoiceData.additionalFees]
  )
  const total = useMemo(
    () => (invoiceData.taxIncluded ? subtotal : subtotal + taxes) + fees,
    [invoiceData.taxIncluded, subtotal, taxes, fees]
  )

  return (
    <div className="relative w-full max-w-[794px] sm:w-[794px] min-h-[297mm] bg-white shadow-lg p-2 sm:p-8 mb-8">
      {/* Gradient Background */}
      <div className="absolute top-0 left-0 right-0 h-[25%] bg-gradient-to-b from-indigo-100 to-indigo-0 opacity-70" />

      {/* Invoice Header */}
      <div className="flex flex-col sm:flex-row gap-4 sm:gap-8 justify-between items-start mb-8 relative">
        <div className="w-full flex flex-col space-y-2">
          <ShadyFormInput
            type="text"
            value={invoiceData.title}
            onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "title", value: e.target.value })}
            className="text-2xl sm:text-4xl font-extrabold"
            placeholder="FACTURE"
            required
          />
          <FormInput
            placeholder="N° de facture ou sous-titre"
            value={invoiceData.invoiceNumber}
            onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "invoiceNumber", value: e.target.value })}
            className="w-full sm:w-[200px] font-medium"
          />
          <FormInput
            placeholder="Objet ou nom du projet (facultatif)"
            value={invoiceData.objet ?? ""}
            onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "objet", value: e.target.value })}
            className="w-full text-lg font-semibold"
          />
        </div>

        <div className="flex flex-col items-end gap-2 mt-4 sm:mt-0">
          <FormAvatar
            name="businessLogo"
            className="w-[120px] h-[60px] sm:w-[220px] sm:h-[100px]"
            defaultValue={invoiceData.businessLogo || ""}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) {
                const objectUrl = URL.createObjectURL(file)
                dispatch({ type: "UPDATE_FIELD", field: "businessLogo", value: objectUrl })
              } else {
                dispatch({ type: "UPDATE_FIELD", field: "businessLogo", value: null })
              }
            }}
          />
          <FormTextarea
            rows={2}
            value={invoiceData.contact ?? ""}
            onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "contact", value: e.target.value })}
            className="min-h-0 w-[220px] py-1 text-right text-xs md:text-xs"
            placeholder="Contact : nom, e-mail (facultatif)"
          />
        </div>
      </div>

      {/* Company and Bill To */}
      <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-8 mb-8">
        <div className="flex flex-col gap-1">
          <ShadyFormInput
            type="text"
            value={invoiceData.companyDetailsLabel}
            onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "companyDetailsLabel", value: e.target.value })}
            className="text-xs sm:text-sm font-medium"
          />
          <FormTextarea
            value={invoiceData.companyDetails}
            onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "companyDetails", value: e.target.value })}
            rows={4}
            placeholder="Nom, adresse, NPA, ville, pays, n° TVA"
            required
          />
        </div>
        <div className="flex flex-col gap-1">
          <ShadyFormInput
            type="text"
            value={invoiceData.billToLabel}
            onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "billToLabel", value: e.target.value })}
            className="text-xs sm:text-sm font-medium"
          />
          {clients.length > 0 && (
            <div className="flex items-center gap-1">
              <select
                className="w-full rounded-md border bg-background px-2 py-1 text-sm"
                value=""
                onChange={(e) =>
                  e.target.value && dispatch({ type: "UPDATE_FIELD", field: "billTo", value: e.target.value })
                }
              >
                <option value="">📇 Choisir dans le carnet…</option>
                {clients.map((c) => (
                  <option key={c} value={c}>
                    {c.split("\n").slice(0, 2).join(" · ")}
                  </option>
                ))}
              </select>
              {onOublierClient && clients.includes(invoiceData.billTo.trim()) && (
                <button
                  type="button"
                  title="Retirer ce client du carnet"
                  className="px-1 text-sm text-muted-foreground hover:text-foreground"
                  onClick={() => onOublierClient(invoiceData.billTo)}
                >
                  ✖
                </button>
              )}
            </div>
          )}
          <FormTextarea
            value={invoiceData.billTo}
            onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "billTo", value: e.target.value })}
            rows={4}
            placeholder="Nom du client, adresse, NPA, ville, pays, n° TVA"
            required
          />
        </div>
      </div>

      <div className="relative flex flex-col sm:flex-row items-start sm:items-end justify-between mb-8 gap-4">
        <div className="flex flex-row items-center gap-4 w-full sm:w-auto">
          <div className="flex flex-col gap-1 w-full">
            <ShadyFormInput
              type="text"
              value={invoiceData.issueDateLabel}
              onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "issueDateLabel", value: e.target.value })}
              className="text-xs sm:text-sm font-medium"
            />
            <FormInput
              type="date"
              value={invoiceData.date}
              onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "date", value: e.target.value })}
              className="w-full border-b border-gray-300 py-1"
              required
            />
          </div>

          <div className="flex flex-col gap-1 w-full">
            <ShadyFormInput
              type="text"
              value={invoiceData.dueDateLabel}
              onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "dueDateLabel", value: e.target.value })}
              className="text-xs sm:text-sm font-medium"
            />
            <FormInput
              type="date"
              value={invoiceData.dueDate}
              onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "dueDate", value: e.target.value })}
              required
            />
          </div>
        </div>

        <div className="w-full sm:w-auto flex justify-end">
          <FormSelectCurrency
            currencies={currencies}
            value={invoiceData.currency}
            onValueChange={(value) => dispatch({ type: "UPDATE_FIELD", field: "currency", value })}
          />
        </div>
      </div>

      {/* Items Section - Refactored to use only flex divs */}
      <div className="mb-8">
        <div className="border rounded-lg overflow-hidden">
          {/* Header row for column titles */}
          <div className="hidden sm:flex bg-gray-50 text-xs font-medium text-gray-500 uppercase tracking-wider border-b">
            <div className="flex-1 px-4 py-3">
              <ShadyFormInput
                type="text"
                value={invoiceData.itemLabel}
                onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "itemLabel", value: e.target.value })}
                className="text-xs font-medium text-gray-500 uppercase tracking-wider"
              />
            </div>
            <div className="w-20 px-4 py-3 text-right">
              <ShadyFormInput
                type="text"
                value={invoiceData.quantityLabel}
                onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "quantityLabel", value: e.target.value })}
                className="text-xs font-medium text-gray-500 uppercase tracking-wider text-right w-full"
              />
            </div>
            <div className="w-28 px-4 py-3 text-right">
              <ShadyFormInput
                type="text"
                value={invoiceData.unitPriceLabel}
                onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "unitPriceLabel", value: e.target.value })}
                className="text-xs font-medium text-gray-500 uppercase tracking-wider text-right w-full"
              />
            </div>
            <div className="w-28 px-4 py-3 text-right">
              <ShadyFormInput
                type="text"
                value={invoiceData.subtotalLabel}
                onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "subtotalLabel", value: e.target.value })}
                className="text-xs font-medium text-gray-500 uppercase tracking-wider text-right w-full"
              />
            </div>
            <div className="w-10 px-2 py-3"></div>
          </div>

          {/* Invoice items */}
          <div className="flex flex-col divide-y divide-gray-200">
            {invoiceData.items.map((item, index) => (
              <ItemRow
                key={index}
                item={item}
                index={index}
                onChange={updateItem}
                onRemove={removeItem}
                currency={invoiceData.currency}
              />
            ))}
          </div>

          <div className="flex flex-wrap gap-2 m-2 sm:m-3">
            <Button onClick={addItem} className="w-full sm:w-auto">
              + Ajouter un article
            </Button>
            <Button variant="outline" onClick={() => dispatch({ type: "ADD_KM" })} className="w-full sm:w-auto">
              🚗 + Ajouter des kilomètres
            </Button>
          </div>
        </div>
      </div>

      {/* Notes */}
      <div className="mb-8">
        <FormTextarea
          value={invoiceData.notes}
          onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "notes", value: e.target.value })}
          className="w-full border border-gray-300 rounded p-2 text-xs sm:text-sm"
          rows={3}
          placeholder="Notes ou conditions"
        />
      </div>

      {/* Summary */}
      <div className="flex justify-end">
        <div className="w-full sm:w-72 space-y-2">
          <div className="flex justify-between">
            <ShadyFormInput
              type="text"
              value={invoiceData.summarySubtotalLabel}
              onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "summarySubtotalLabel", value: e.target.value })}
              className="text-xs sm:text-sm font-medium text-gray-600"
            />
            <span className="text-xs sm:text-sm">{formatCurrency(subtotal * 100, invoiceData.currency)}</span>
          </div>

          <div className="flex flex-col gap-2 items-start">
            {/* Additional Taxes */}
            {invoiceData.additionalTaxes.map((tax, index) => (
              <TaxRow
                key={index}
                tax={tax}
                index={index}
                onChange={updateAdditionalTax}
                onRemove={removeAdditionalTax}
                currency={invoiceData.currency}
              />
            ))}

            <div className="w-full flex justify-end">
              <Button onClick={addAdditionalTax} className="w-full sm:w-auto">
                + Ajouter une taxe
              </Button>
            </div>

            {invoiceData.additionalFees.map((fee, index) => (
              <FeeRow
                key={index}
                fee={fee}
                index={index}
                onChange={updateAdditionalFee}
                onRemove={removeAdditionalFee}
                currency={invoiceData.currency}
              />
            ))}

            <div className="w-full flex justify-end">
              <Button onClick={addAdditionalFee} className="w-full sm:w-auto">
                + Ajouter des frais ou une remise
              </Button>
            </div>
          </div>

          <label className="flex items-center space-x-1">
            <input
              type="checkbox"
              checked={invoiceData.taxIncluded}
              onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "taxIncluded", value: e.target.checked })}
              className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 rounded"
            />
            <span className="text-gray-600 text-xs sm:text-sm">Taxes comprises dans le prix</span>
          </label>
          <div className="flex justify-between border-t pt-2">
            <ShadyFormInput
              type="text"
              value={invoiceData.summaryTotalLabel}
              onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "summaryTotalLabel", value: e.target.value })}
              className="text-sm sm:text-md font-bold"
            />
            <span className="text-sm sm:text-md font-bold text-nowrap">
              {formatCurrency(total * 100, invoiceData.currency)}
            </span>
          </div>
        </div>
      </div>

      {/* Bank Details Footer (pas sur un devis) */}
      <div className={invoiceData.devis ? "hidden" : "mt-8 pt-8 border-t"}>
        <textarea
          value={invoiceData.bankDetails}
          onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "bankDetails", value: e.target.value })}
          className="text-center text-xs sm:text-sm text-muted-foreground w-full mx-auto border border-gray-300 rounded p-2"
          rows={3}
          placeholder="Coordonnées bancaires : numéro de compte, banque, IBAN, SWIFT/BIC, ton e-mail (facultatif)"
          required={!invoiceData.devis}
        />
        <label className="mt-3 flex items-center justify-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={invoiceData.qrBill !== false}
            onChange={(e) => dispatch({ type: "UPDATE_FIELD", field: "qrBill", value: e.target.checked })}
          />
          QR-facture en bas de page (IBAN pris dans les coordonnées bancaires)
          {invoiceData.qrBill !== false && qrBillProblem(invoiceData) && (
            <span className="text-amber-600">⚠ {qrBillProblem(invoiceData)}</span>
          )}
        </label>
      </div>
    </div>
  )
}

function ShadyFormInput({ className = "", ...props }: { className?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`bg-transparent border border-transparent outline-none p-0 w-full hover:border-dashed hover:border-gray-200 hover:bg-gray-50 focus:bg-gray-50 hover:rounded-sm ${className}`}
      {...props}
    />
  )
}
