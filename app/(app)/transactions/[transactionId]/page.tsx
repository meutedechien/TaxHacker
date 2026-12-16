import { FormTextarea } from "@/components/forms/simple"
import TransactionEditForm from "@/components/transactions/edit"
import TransactionFiles from "@/components/transactions/transaction-files"
import { ErreurPanel } from "@/components/transactions/erreur"
import { prisma } from "@/lib/db"
import { formatCurrency } from "@/lib/utils"
import { Card } from "@/components/ui/card"
import { getCurrentUser } from "@/lib/auth"
import { incompleteTransactionFields } from "@/lib/stats"
import { getCategories } from "@/models/categories"
import { getCurrencies } from "@/models/currencies"
import { getFields } from "@/models/fields"
import { getFilesByTransactionId } from "@/models/files"
import { getProjects } from "@/models/projects"
import { getSettings } from "@/models/settings"
import { getTransactionById } from "@/models/transactions"
import Link from "next/link"
import { notFound } from "next/navigation"

export default async function TransactionPage({ params }: { params: Promise<{ transactionId: string }> }) {
  const { transactionId } = await params
  const user = await getCurrentUser()
  const transaction = await getTransactionById(transactionId, user.id)
  if (!transaction) {
    notFound()
  }

  const files = await getFilesByTransactionId(transactionId, user.id)
  const categories = await getCategories(user.id)
  const currencies = await getCurrencies(user.id)
  const settings = await getSettings(user.id)
  const fields = await getFields(user.id)
  const projects = await getProjects(user.id)
  const incompleteFields = incompleteTransactionFields(fields, transaction)
  // ponytail: liste complète des transactions dans le menu ; recherche si elles deviennent des milliers
  const toutes = await prisma.transaction.findMany({
    where: { userId: user.id, id: { not: transactionId } },
    select: { id: true, issuedAt: true, name: true, total: true, currencyCode: true, type: true, correctionId: true },
    orderBy: { issuedAt: "desc" },
  })
  const libelle = (t: (typeof toutes)[number]) =>
    `${t.issuedAt ? t.issuedAt.toLocaleDateString("fr-CH") : "sans date"} · ${t.type === "income" ? "▼" : "▲"} ${formatCurrency(t.total || 0, t.currencyCode || "CHF")} · ${t.name || "sans nom"}`

  return (
    <div className="flex flex-wrap flex-row items-start justify-center gap-4 max-w-6xl">
      <Card className="w-full flex-1 flex flex-col flex-wrap justify-center items-start overflow-hidden bg-gradient-to-br from-violet-50/80 via-indigo-50/80 to-white dark:from-violet-950/40 dark:via-indigo-950/30 dark:to-card dark:border-violet-900/60 border-violet-200/60">
        {incompleteFields.length > 0 && (
          <div className="w-full flex flex-col gap-1 rounded-md bg-yellow-50 p-5">
            <span>
              Champs incomplets : <strong>{incompleteFields.map((field) => field.name).join(", ")}</strong>
            </span>
            <span className="text-xs text-muted-foreground">
              You can decide which fields are required for you in{" "}
              <Link href="/settings/fields" className="underline">
                Réglages des champs
              </Link>
              .
            </span>
          </div>
        )}
        <div className="w-full p-5">
          <ErreurPanel
            transactionId={transaction.id}
            erreur={transaction.erreur}
            corrigee={transaction.erreurCorrigee}
            correctionId={transaction.correctionId}
            autres={toutes.map((t) => ({ id: t.id, libelle: libelle(t) }))}
            corrige={toutes
              .filter((t) => t.correctionId === transaction.id)
              .map((t) => ({ id: t.id, libelle: libelle(t) }))}
          />
          <div className="h-4" />
          <TransactionEditForm
            transaction={transaction}
            categories={categories}
            currencies={currencies}
            settings={settings}
            fields={fields}
            projects={projects}
          />

          {transaction.text && (
            <details className="mt-10">
              <summary className="cursor-pointer text-sm font-medium">Texte reconnu</summary>
              <Card className="flex items-stretch p-2 max-w-6xl">
                <div className="flex-1">
                  <FormTextarea
                    name="text"
                    defaultValue={transaction.text || ""}
                    hideIfEmpty={true}
                    className="w-full h-[400px]"
                  />
                </div>
              </Card>
            </details>
          )}
        </div>
      </Card>

      <div className="w-1/2 max-w-[400px] space-y-4">
        <TransactionFiles transaction={transaction} files={files} />
      </div>
    </div>
  )
}
