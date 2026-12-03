"use client"

import { useNotification } from "@/app/(app)/context"
import { deleteTransactionAction } from "@/app/(app)/transactions/actions"
import { deleteUnsortedFileAction, saveDraftAction, saveFileAsTransactionAction } from "@/app/(app)/unsorted/actions"
import { CurrencyConverterTool } from "@/components/agents/currency-converter"
import { ItemsDetectTool } from "@/components/agents/items-detect"
import ToolWindow from "@/components/agents/tool-window"
import { FormError } from "@/components/forms/error"
import { FormSelectCategory } from "@/components/forms/select-category"
import { FormSelectCurrency } from "@/components/forms/select-currency"
import { FormSelectProject } from "@/components/forms/select-project"
import { FormSelectType } from "@/components/forms/select-type"
import { FormInput, FormTextarea, FormChoice } from "@/components/forms/simple"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ActionState } from "@/lib/actions"
import { analyzeLimiter, analyzeProgress } from "@/lib/analyze-queue"
import { Category, Currency, Field, File, Project, Transaction } from "@/prisma/client"
import { format } from "date-fns"
import { carteInutile } from "@/lib/paiement"
import { ArrowDownToLine, Brain, Loader2, Trash2 } from "lucide-react"
import { startTransition, useEffect, useActionState, useMemo, useRef, useState } from "react"
import { useFormStatus } from "react-dom"
import { DuplicateModal } from "../transactions/duplicate-modal"

const MAX_ANALYZE_RETRIES = 8
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function SaveButton({ isSaving }: { isSaving: boolean }) {
  const { pending } = useFormStatus()
  const loading = pending || isSaving

  return (
    <Button type="submit" disabled={loading} data-save-button>
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          Enregistrement…
        </>
      ) : (
        <>
          <ArrowDownToLine className="h-4 w-4" />
          Enregistrer comme transaction
        </>
      )}
    </Button>
  )
}

export default function AnalyzeForm({
  file,
  categories,
  projects,
  currencies,
  fields,
  settings,
  analyzeConcurrency,
}: {
  file: File
  categories: Category[]
  projects: Project[]
  currencies: Currency[]
  fields: Field[]
  settings: Record<string, string>
  analyzeConcurrency: number
}) {
  const { showNotification } = useNotification()
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [hasAnalyzed, setHasAnalyzed] = useState(Object.keys(file.cachedParseResult || {}).length > 0)
  const [analyzeStep, setAnalyzeStep] = useState<string>("")
  const [analyzeError, setAnalyzeError] = useState<string>("")
  const [deleteState, deleteAction, isDeleting] = useActionState(deleteUnsortedFileAction, null)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState(false)
  const [duplicateData, setDuplicateData] = useState<ActionState<Transaction>["duplicateData"] | null>(null)
  const [pendingFormData, setPendingFormData] = useState<FormData | null>(null)

  useEffect(() => {
    analyzeLimiter.setMax(analyzeConcurrency)
  }, [analyzeConcurrency])

  useEffect(() => {
    return () => analyzeProgress.clear(file.id)
  }, [file.id])

  const fieldMap = useMemo(() => {
    return fields.reduce(
      (acc, field) => {
        acc[field.code] = field
        return acc
      },
      {} as Record<string, Field>
    )
  }, [fields])

  const extraFields = useMemo(() => fields.filter((field) => field.isExtra), [fields])
  const initialFormState = useMemo(() => {
    const baseState = {
      name: file.filename,
      merchant: "",
      description: "",
      type: settings.default_type,
      total: 0.0,
      currencyCode: settings.default_currency,
      convertedTotal: 0.0,
      convertedCurrencyCode: settings.default_currency,
      categoryCode: settings.default_category,
      projectCode: settings.default_project,
      issuedAt: "",
      note: "",
      text: "",
      items: [],
    }

    // Add extra fields
    const extraFieldsState = extraFields.reduce(
      (acc, field) => {
        acc[field.code] = ""
        return acc
      },
      {} as Record<string, string>
    )

    // Load cached results if they exist
    const cachedResults = file.cachedParseResult
      ? Object.fromEntries(
          Object.entries(file.cachedParseResult as Record<string, string>).filter(
            ([, value]) => value !== null && value !== undefined && value !== ""
          )
        )
      : {}

    return {
      ...baseState,
      ...extraFieldsState,
      ...cachedResults,
    }
  }, [file.filename, settings, extraFields, file.cachedParseResult])
  const [formData, setFormData] = useState(initialFormState)

  // brouillon : chaque modification est gardée (après 0,8 s sans frappe), pour la retrouver en revenant
  const [brouillon, setBrouillon] = useState("")
  const premier = useRef(true)
  useEffect(() => {
    if (premier.current) {
      premier.current = false
      return
    }
    setBrouillon("…")
    const t = setTimeout(() => {
      saveDraftAction(file.id, formData)
        .then(() => setBrouillon("✓ Brouillon gardé"))
        .catch(() => setBrouillon("⚠ Brouillon non gardé"))
    }, 800)
    return () => clearTimeout(t)
  }, [formData, file.id])

  async function saveAsTransaction(formData: FormData) {
    setSaveError("")
    setIsSaving(true)
    startTransition(async () => {
      const result = await saveFileAsTransactionAction(null, formData)
      setIsSaving(false)

      if (result.success) {
        showNotification({ code: "global.banner", message: "Enregistré !", type: "success" })
        showNotification({ code: "sidebar.transactions", message: "new" })
        setTimeout(() => showNotification({ code: "sidebar.transactions", message: "" }), 3000)
      } else if (result.error === "DUPLICATE_FOUND" && result.duplicateData) {
        setDuplicateData(result.duplicateData)
        setPendingFormData(formData) // Save the form data so we can retry later
        setIsDuplicateModalOpen(true)
      } else {
        setSaveError(result.error ? result.error : "Un problème est survenu…")
        showNotification({ code: "global.banner", message: "Échec de l’enregistrement", type: "failed" })
      }
    })
  }

  const handleForceSave = () => {
    if (!pendingFormData) return

    setIsDuplicateModalOpen(false)

    const newFormData = new FormData()
    for (const [key, value] of pendingFormData.entries()) {
      newFormData.append(key, value)
    }
    newFormData.append("forceSave", "true")

    saveAsTransaction(newFormData)
  }

  const handleCancelDuplicate = () => {
    setIsDuplicateModalOpen(false)
    setPendingFormData(null)
    setDuplicateData(null)
  }
  const handleReplaceOld = async () => {
    if (!duplicateData || !pendingFormData) return

    setIsDuplicateModalOpen(false)
    setIsSaving(true)

    try {
      await deleteTransactionAction(null, duplicateData.existingTransaction.id)

      await saveAsTransaction(pendingFormData)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Impossible de remplacer la transaction")
    } finally {
      setIsSaving(false)
    }
  }

  const startAnalyze = async () => {
    setIsAnalyzing(true)
    setAnalyzeError("")
    analyzeProgress.setState(file.id, "queued")
    let attempt = 0
    try {
      let response: Response
      while (true) {
        setAnalyzeStep(attempt < 3 ? "Analyse en cours…" : "Analyse en cours… (nouvel essai)")
        response = await analyzeLimiter.run(async () => {
          analyzeProgress.setState(file.id, "analyzing")
          return fetch("/api/unsorted/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fileId: file.id }),
          })
        })
        if (response.status === 429 && attempt < MAX_ANALYZE_RETRIES) {
          analyzeProgress.setState(file.id, "queued")
          analyzeLimiter.reduceMax()
          attempt += 1
          await delay(Math.min(2000 * 2 ** (attempt - 1), 30000))
          continue
        }
        break
      }
      const results = await response.json()

      console.log("Analysis results:", results)

      if (!results.success) {
        analyzeProgress.setState(file.id, "error")
        setAnalyzeError(results.error ? results.error : "Un problème est survenu…")
      } else {
        analyzeProgress.setState(file.id, "done")
        setHasAnalyzed(true)
        const nonEmptyFields = Object.fromEntries(
          Object.entries(results.data?.output || {}).filter(
            ([, value]) => value !== null && value !== undefined && value !== ""
          )
        )
        setFormData({ ...formData, ...nonEmptyFields })
      }
    } catch (error) {
      analyzeProgress.setState(file.id, "error")
      console.error("Analysis failed:", error)
      setAnalyzeError(error instanceof Error ? error.message : "L’analyse a échoué")
    } finally {
      setIsAnalyzing(false)
      setAnalyzeStep("")
    }
  }

  return (
    <>
      {file.isSplitted ? (
        <div className="flex justify-end">
          <Badge variant="outline">Ce fichier a été séparé</Badge>
        </div>
      ) : (
        <Button className="w-full mb-6 py-6 text-lg" onClick={startAnalyze} disabled={isAnalyzing} data-analyze-button>
          {isAnalyzing ? (
            <>
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              <span>{analyzeStep}</span>
            </>
          ) : (
            <>
              <Brain className="mr-1 h-4 w-4" />
              <span>{hasAnalyzed ? "Relancer l’analyse" : "Analyser avec l’IA"}</span>
            </>
          )}
        </Button>
      )}

      <div>{analyzeError && <FormError>{analyzeError}</FormError>}</div>

      <form className="space-y-4" action={saveAsTransaction}>
        <input type="hidden" name="fileId" value={file.id} />
        <FormInput
          title={fieldMap.name.name}
          name="name"
          value={formData.name}
          onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
          required={fieldMap.name.isRequired}
        />

        <FormInput
          title={fieldMap.merchant.name}
          name="merchant"
          value={formData.merchant}
          onChange={(e) => setFormData((prev) => ({ ...prev, merchant: e.target.value }))}
          hideIfEmpty={!fieldMap.merchant.isVisibleInAnalysis}
          required={fieldMap.merchant.isRequired}
        />

        <FormInput
          title={fieldMap.description.name}
          name="description"
          value={formData.description}
          onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
          hideIfEmpty={!fieldMap.description.isVisibleInAnalysis}
          required={fieldMap.description.isRequired}
        />

        <div className="flex flex-wrap gap-4">
          <FormInput
            title={fieldMap.total.name}
            name="total"
            type="number"
            step="0.01"
            value={formData.total || ""}
            onChange={(e) => {
              const newValue = parseFloat(e.target.value || "0")
              if (!isNaN(newValue)) {
                setFormData((prev) => ({ ...prev, total: newValue }))
              }
            }}
            className="w-32"
            required={fieldMap.total.isRequired}
          />

          <FormSelectCurrency
            title={fieldMap.currencyCode.name}
            currencies={currencies}
            name="currencyCode"
            value={formData.currencyCode}
            onValueChange={(value) => setFormData((prev) => ({ ...prev, currencyCode: value }))}
            hideIfEmpty={!fieldMap.currencyCode.isVisibleInAnalysis}
            required={fieldMap.currencyCode.isRequired}
          />

          <FormSelectType
            title={fieldMap.type.name}
            name="type"
            value={formData.type}
            onValueChange={(value) => setFormData((prev) => ({ ...prev, type: value }))}
            hideIfEmpty={!fieldMap.type.isVisibleInAnalysis}
            required={fieldMap.type.isRequired}
          />
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="enAttente" value="1" className="h-4 w-4" />
          Pas encore payée
          {formData.type === "income" ? " : le client doit encore payer (à encaisser)" : " : à payer plus tard"}
        </label>

        {formData.total != 0 && formData.currencyCode && formData.currencyCode !== settings.default_currency && (
          <ToolWindow
            title={`Taux de change du ${format(
              formData.issuedAt && !isNaN(Date.parse(formData.issuedAt + "T00:00:00"))
                ? new Date(formData.issuedAt + "T00:00:00")
                : new Date(),
              "d MMMM yyyy"
            )}`}
          >
            <CurrencyConverterTool
              originalTotal={formData.total}
              originalCurrencyCode={formData.currencyCode}
              targetCurrencyCode={settings.default_currency}
              date={
                formData.issuedAt && !isNaN(Date.parse(formData.issuedAt + "T00:00:00"))
                  ? new Date(formData.issuedAt + "T00:00:00")
                  : new Date()
              }
              onChange={(value) => setFormData((prev) => ({ ...prev, convertedTotal: value }))}
            />
            <input type="hidden" name="convertedCurrencyCode" value={settings.default_currency} />
          </ToolWindow>
        )}

        <div className="flex flex-row gap-4">
          <FormInput
            title={fieldMap.issuedAt.name}
            type="date"
            name="issuedAt"
            value={formData.issuedAt}
            onChange={(e) => setFormData((prev) => ({ ...prev, issuedAt: e.target.value }))}
            hideIfEmpty={!fieldMap.issuedAt.isVisibleInAnalysis}
            required={fieldMap.issuedAt.isRequired}
          />
        </div>

        <div className="flex flex-row gap-4">
          <FormSelectCategory
            title={fieldMap.categoryCode.name}
            categories={categories}
            type={formData.type}
            name="categoryCode"
            value={formData.categoryCode}
            onValueChange={(value) => setFormData((prev) => ({ ...prev, categoryCode: value }))}
            placeholder="Choisir une catégorie"
            hideIfEmpty={!fieldMap.categoryCode.isVisibleInAnalysis}
            required={fieldMap.categoryCode.isRequired}
          />

          {projects.length > 0 && (
            <FormSelectProject
              title={fieldMap.projectCode.name}
              projects={projects}
              name="projectCode"
              value={formData.projectCode}
              onValueChange={(value) => setFormData((prev) => ({ ...prev, projectCode: value }))}
              placeholder="Choisir un projet"
              emptyValue="Aucun projet"
              hideIfEmpty={!fieldMap.projectCode.isVisibleInAnalysis}
              required={fieldMap.projectCode.isRequired}
            />
          )}
        </div>

        <FormInput
          title={fieldMap.note.name}
          name="note"
          value={formData.note}
          onChange={(e) => setFormData((prev) => ({ ...prev, note: e.target.value }))}
          hideIfEmpty={!fieldMap.note.isVisibleInAnalysis}
          required={fieldMap.note.isRequired}
        />

        {extraFields
          .filter((f) => !(f.code === "carte" && carteInutile((formData as Record<string, unknown>).moyen_paiement)))
          .map((field) =>
            Array.isArray(field.options) ? (
              <FormChoice
                key={field.code}
                title={field.name}
                name={field.code}
                options={field.options as string[]}
                value={(formData[field.code as keyof typeof formData] as string) || ""}
                onChange={(v) => setFormData((prev) => ({ ...prev, [field.code]: v }))}
              />
            ) : (
              <FormInput
                key={field.code}
                type="text"
                title={field.name}
                name={field.code}
                value={formData[field.code as keyof typeof formData]}
                onChange={(e) => setFormData((prev) => ({ ...prev, [field.code]: e.target.value }))}
                hideIfEmpty={!field.isVisibleInAnalysis}
                required={field.isRequired}
              />
            )
          )}

        {formData.items && formData.items.length > 0 && (
          <ToolWindow title="Articles détectés">
            <ItemsDetectTool file={file} data={formData} />
          </ToolWindow>
        )}

        <div className="hidden">
          <input type="text" name="items" value={JSON.stringify(formData.items)} readOnly />
          <FormTextarea
            title={fieldMap.text.name}
            name="text"
            value={formData.text}
            onChange={(e) => setFormData((prev) => ({ ...prev, text: e.target.value }))}
            hideIfEmpty={!fieldMap.text.isVisibleInAnalysis}
          />
        </div>

        <div className="flex justify-between gap-4 pt-6">
          <Button
            type="button"
            onClick={() => startTransition(() => deleteAction(file.id))}
            variant="destructive"
            disabled={isDeleting}
          >
            {isDeleting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Suppression…
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4" />
                Supprimer
              </>
            )}
          </Button>

          <span className="ml-auto self-center text-xs text-muted-foreground">{brouillon}</span>
          <SaveButton isSaving={isSaving} />
        </div>

        <div>
          {deleteState?.error && <FormError>{deleteState.error}</FormError>}
          {saveError && <FormError>{saveError}</FormError>}
        </div>
      </form>
      <DuplicateModal
        isOpen={isDuplicateModalOpen}
        onOpenChange={setIsDuplicateModalOpen}
        duplicateData={duplicateData}
        onKeepBoth={handleForceSave} // This should trigger the action again with forceSave: true
        onReplaceOld={handleReplaceOld}
        onCancel={handleCancelDuplicate} // This should just close the modal
      />
    </>
  )
}
