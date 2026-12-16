import { listeCourte } from "@/models/transactions"
import { ExportTransactionsDialog } from "@/components/export/transactions"
import { UploadButton } from "@/components/files/upload-button"
import { TransactionSearchAndFilters } from "@/components/transactions/filters"
import { TransactionList } from "@/components/transactions/list"
import { NewTransactionDialog } from "@/components/transactions/new"
import { Pagination } from "@/components/transactions/pagination"
import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { Piece, Visionneuse } from "../releves/visionneuse"
import { getCategories } from "@/models/categories"
import { getFields } from "@/models/fields"
import { getProjects } from "@/models/projects"
import { getTransactions, TransactionFilters } from "@/models/transactions"
import { Download, Plus, Upload } from "lucide-react"
import { Metadata } from "next"
import { redirect } from "next/navigation"

export const metadata: Metadata = {
  title: "Transactions",
  description: "Gère tes transactions",
}

const TRANSACTIONS_PER_PAGE = 500

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<TransactionFilters> }) {
  const { page, ...filters } = await searchParams
  const user = await getCurrentUser()
  const { transactions, total } = await getTransactions(user.id, filters, {
    limit: TRANSACTIONS_PER_PAGE,
    offset: ((page ?? 1) - 1) * TRANSACTIONS_PER_PAGE,
  })
  const categories = await getCategories(user.id)
  const projects = await getProjects(user.id)
  const fields = await getFields(user.id)
  // petite fenêtre (comme dans Relevés) au clic sur une transaction
  const ids = (f: unknown) => (Array.isArray(f) ? f.filter((x): x is string => typeof x === "string") : [])
  const fichiers = await prisma.file.findMany({
    where: { userId: user.id, id: { in: transactions.flatMap((t) => ids(t.files)) } },
    select: { id: true, filename: true },
  })
  const nomFichier = new Map(fichiers.map((f) => [f.id, f.filename]))
  const pieces: Piece[] = transactions.map((t) => ({
    cle: t.id,
    ligneId: null,
    libelle: null,
    compte: null,
    montant: (t.type === "income" ? 1 : -1) * (t.total ?? 0),
    devise: t.currencyCode || "CHF",
    date: t.issuedAt?.toISOString() ?? "",
    tx: {
      id: t.id,
      name: t.name,
      merchant: t.merchant,
      categoryCode: t.categoryCode,
      projectCode: t.projectCode,
      note: t.note,
      erreur: t.erreur,
      erreurCorrigee: t.erreurCorrigee,
      correctionId: t.correctionId,
      fichiers: ids(t.files).map((id) => ({ id, nom: nomFichier.get(id) || "fichier" })),
    },
  }))

  // Reset page if user clicks a filter and no transactions are found
  if (page && page > 1 && transactions.length === 0) {
    const params = new URLSearchParams(filters as Record<string, string>)
    redirect(`?${params.toString()}`)
  }

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-2 mb-8">
        <h2 className="flex flex-row gap-3 md:gap-5">
          <span className="text-3xl font-bold tracking-tight">Transactions</span>
          <span className="text-3xl tracking-tight opacity-20">{total}</span>
        </h2>
        <div className="flex gap-2">
          <ExportTransactionsDialog fields={fields} categories={categories} projects={projects} total={total}>
            <Download /> <span className="hidden md:block">Exporter</span>
          </ExportTransactionsDialog>
          <NewTransactionDialog>
            <Plus /> <span className="hidden md:block">Ajouter une transaction</span>
          </NewTransactionDialog>
        </div>
      </header>

      <TransactionSearchAndFilters categories={categories} projects={projects} fields={fields} />

      <main>
        <TransactionList transactions={transactions} fields={fields} />
        <Visionneuse pieces={pieces} categories={categories} projets={projects} toutes={await listeCourte(user.id)} />

        {total > TRANSACTIONS_PER_PAGE && <Pagination totalItems={total} itemsPerPage={TRANSACTIONS_PER_PAGE} />}

        {transactions.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 h-full min-h-[400px]">
            <p className="text-muted-foreground">Aucune transaction pour l’instant. Crée la première !</p>
            <div className="flex flex-row gap-5 mt-8">
              <UploadButton>
                <Upload /> Analyser une nouvelle facture
              </UploadButton>
              <NewTransactionDialog>
                <Plus />
                Ajouter à la main
              </NewTransactionDialog>
            </div>
          </div>
        )}
      </main>
    </>
  )
}
