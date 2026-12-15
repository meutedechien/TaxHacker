import { SettingsMap } from "@/models/settings"
import { User } from "@/prisma/client"
import { addDays, format } from "date-fns"
import { InvoiceFormData } from "./components/invoice-page"

export interface InvoiceTemplate {
  id?: string
  name: string
  formData: InvoiceFormData
}

// Numéro par défaut : date + heure de création (unique sauf deux factures la même minute), ex. 20261201-1432
export const numeroParDefaut = () => format(new Date(), "yyyyMMdd-HHmm")

export default function defaultTemplates(user: User, settings: SettingsMap): InvoiceTemplate[] {
  const defaultTemplate: InvoiceFormData = {
    title: "FACTURE",
    businessLogo: user.businessLogo,
    invoiceNumber: numeroParDefaut(),
    date: format(new Date(), "yyyy-MM-dd"),
    dueDate: format(addDays(new Date(), 30), "yyyy-MM-dd"),
    currency: settings.default_currency || "CHF",
    companyDetails: `${user.businessName}\n${user.businessAddress || ""}`,
    companyDetailsLabel: "Facturé par",
    billTo: "",
    billToLabel: "Facturé à",
    items: [{ name: "", subtitle: "", showSubtitle: false, quantity: 1, unitPrice: 0, subtotal: 0 }],
    taxIncluded: true,
    additionalTaxes: [],
    additionalFees: [],
    notes: "",
    bankDetails: user.businessBankDetails || "",
    issueDateLabel: "Date",
    dueDateLabel: "Échéance",
    itemLabel: "Description",
    quantityLabel: "Qté",
    unitPriceLabel: "Prix unit.",
    subtotalLabel: "Montant",
    summarySubtotalLabel: "Sous-total",
    summaryTotalLabel: "Total",
  }

  // devis : même mise en page, sans QR-facture ni coordonnées bancaires
  const devisTemplate: InvoiceFormData = {
    ...defaultTemplate,
    devis: true,
    title: "DEVIS",
    invoiceNumber: "D-" + numeroParDefaut(),
    companyDetailsLabel: "Établi par",
    companyDetails: [defaultTemplate.companyDetails.trim(), settings.business_contact].filter(Boolean).join("\n"),
    billToLabel: "Pour",
    dueDateLabel: "Valable jusqu’au",
    notes: "Devis sans engagement, valable 30 jours.\nBon pour accord (date et signature) :",
    bankDetails: "",
    qrBill: false,
  }

  return [
    { name: "Par défaut", formData: defaultTemplate },
    { name: "Devis", formData: devisTemplate },
  ]
}
