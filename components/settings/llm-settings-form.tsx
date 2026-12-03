"use client"

import { fieldsToJsonSchema } from "@/ai/schema"
import { saveSettingsAction, testLLMProviderAction } from "@/app/(app)/settings/actions"
import { FormError } from "@/components/forms/error"
import { FormSelect, FormTextarea } from "@/components/forms/simple"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { PROVIDERS } from "@/lib/llm-providers"
import { DEFAULT_PREVIEW_FORMAT } from "@/lib/previews/format"
import { Field } from "@/prisma/client"
import type { DragEndEvent } from "@dnd-kit/core"
import { closestCenter, DndContext, PointerSensor, useSensor, useSensors } from "@dnd-kit/core"
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CircleCheckBig, Edit, GripVertical, Loader2, Plug, X } from "lucide-react"
import Link from "next/link"
import { useActionState, useState } from "react"

function getInitialProviderOrder(settings: Record<string, string>) {
  let order: string[] = []
  if (!settings.llm_providers) {
    order = ["openai", "google", "mistral", "openai_compatible"]
  } else {
    order = settings.llm_providers.split(",").map((p) => p.trim())
  }
  // Remove duplicates and keep only valid providers
  return order.filter((key, idx) => PROVIDERS.some((p) => p.key === key) && order.indexOf(key) === idx)
}

export default function LLMSettingsForm({
  settings,
  fields,
  isSelfHosted,
}: {
  settings: Record<string, string>
  fields: Field[]
  isSelfHosted: boolean
}) {
  const [saveState, saveAction, pending] = useActionState(saveSettingsAction, null)
  const [providerOrder, setProviderOrder] = useState<string[]>(getInitialProviderOrder(settings))

  // Controlled values for each provider
  const [providerValues, setProviderValues] = useState(() => {
    const values: Record<string, { apiKey: string; model: string; baseUrl: string; maxConcurrency: string }> = {}
    PROVIDERS.forEach((provider) => {
      values[provider.key] = {
        apiKey: settings[provider.apiKeyName],
        model: settings[provider.modelName] || provider.defaultModelName,
        baseUrl: provider.baseUrlName ? settings[provider.baseUrlName] || provider.defaultBaseUrl || "" : "",
        maxConcurrency: settings[provider.maxConcurrencyName] || "1",
      }
    })
    return values
  })

  function handleProviderValueChange(
    providerKey: string,
    field: "apiKey" | "model" | "baseUrl" | "maxConcurrency",
    value: string
  ) {
    setProviderValues((prev) => ({
      ...prev,
      [providerKey]: {
        ...prev[providerKey],
        [field]: value,
      },
    }))
  }

  return (
    <>
      <form action={saveAction} className="space-y-4">
        {isSelfHosted && (
          <div className="space-y-3">
            <label className="text-sm font-medium">Fournisseurs d’IA</label>
            <DndProviderBlocks
              providerOrder={providerOrder}
              setProviderOrder={setProviderOrder}
              providerValues={providerValues}
              handleProviderValueChange={handleProviderValueChange}
            />
            <small className="text-muted-foreground">
              Glisse les blocs pour changer l’ordre. Le premier est prioritaire.
            </small>
            {/* « Tester » ne sauvegarde rien : un bouton ici, sans descendre sous la consigne */}
            <div className="flex flex-row items-center gap-4">
              <Button type="submit" disabled={pending}>
                {pending ? "Enregistrement…" : "Enregistrer les fournisseurs"}
              </Button>
              {saveState?.success && (
                <p className="text-green-500 flex flex-row items-center gap-2">
                  <CircleCheckBig />
                  Enregistré !
                </p>
              )}
            </div>
          </div>
        )}

        {isSelfHosted && <input type="hidden" name="llm_providers" value={providerOrder.join(",")} />}

        {isSelfHosted && (
          <div className="space-y-1">
            <FormSelect
              title="Format d’image pour l’analyse IA"
              name="llm_attachment_format"
              defaultValue={settings.llm_attachment_format || DEFAULT_PREVIEW_FORMAT}
              items={[
                { code: "webp", name: "WebP (plus léger)" },
                { code: "jpeg", name: "JPEG (le plus compatible)" },
                { code: "png", name: "PNG (meilleure qualité, plus lourd)" },
              ]}
            />
            <small className="text-muted-foreground">
              WebP est plus léger, pour les IA en ligne. Prends PNG ou JPEG pour les modèles locaux (Ollama) qui ne
              lisent pas le WebP.
            </small>
          </div>
        )}

        <FormTextarea
          title="Consigne pour l’analyse des fichiers"
          name="prompt_analyse_new_file"
          defaultValue={settings.prompt_analyse_new_file}
          className="h-96"
        />

        <div className="flex flex-row items-center gap-4">
          <Button type="submit" disabled={pending}>
            {pending ? "Enregistrement…" : "Enregistrer"}
          </Button>
          {saveState?.success && (
            <p className="text-green-500 flex flex-row items-center gap-2">
              <CircleCheckBig />
              Enregistré !
            </p>
          )}
        </div>

        {saveState?.error && <FormError>{saveState.error}</FormError>}
      </form>

      <Card className="flex flex-col gap-4 p-4 bg-accent mt-20">
        <CardTitle className="flex flex-row justify-between items-center gap-2">
          <span className="text-md font-medium">
            Current JSON Schema for{" "}
            <a
              href="https://platform.openai.com/docs/guides/structured-outputs?api-mode=responses&lang=javascript"
              target="_blank"
              className="underline"
            >
              réponse structurée
            </a>
          </span>
          <Link
            href="/settings/fields"
            className="text-xs underline inline-flex flex-row items-center gap-1 text-muted-foreground"
          >
            <Edit className="w-4 h-4" /> Modifier les champs
          </Link>
        </CardTitle>
        <pre className="text-xs overflow-hidden text-ellipsis">
          {JSON.stringify(fieldsToJsonSchema(fields), null, 2)}
        </pre>
      </Card>
    </>
  )
}

type DndProviderBlocksProps = {
  providerOrder: string[]
  setProviderOrder: React.Dispatch<React.SetStateAction<string[]>>
  providerValues: Record<string, { apiKey: string; model: string; baseUrl: string; maxConcurrency: string }>
  handleProviderValueChange: (
    providerKey: string,
    field: "apiKey" | "model" | "baseUrl" | "maxConcurrency",
    value: string
  ) => void
}

function DndProviderBlocks({
  providerOrder,
  setProviderOrder,
  providerValues,
  handleProviderValueChange,
}: DndProviderBlocksProps) {
  const sensors = useSensors(useSensor(PointerSensor))
  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = providerOrder.indexOf(active.id as string)
    const newIndex = providerOrder.indexOf(over.id as string)
    setProviderOrder(arrayMove(providerOrder, oldIndex, newIndex))
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={providerOrder} strategy={verticalListSortingStrategy}>
        <div className="my-6 flex flex-col gap-4">
          {providerOrder.map((providerKey, idx) => (
            <SortableProviderBlock
              key={providerKey}
              id={providerKey}
              idx={idx}
              providerKey={providerKey}
              value={providerValues[providerKey]}
              handleValueChange={handleProviderValueChange}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}

type SortableProviderBlockProps = {
  id: string
  idx: number
  providerKey: string
  value: { apiKey: string; model: string; baseUrl: string; maxConcurrency: string }
  handleValueChange: (
    providerKey: string,
    field: "apiKey" | "model" | "baseUrl" | "maxConcurrency",
    value: string
  ) => void
}

type TestState = {
  status: "idle" | "testing" | "success" | "error"
  message?: string
}

function SortableProviderBlock({ id, idx, providerKey, value, handleValueChange }: SortableProviderBlockProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  const [testState, setTestState] = useState<TestState>({ status: "idle" })

  const provider = PROVIDERS.find((p) => p.key === providerKey)
  if (!provider) return null

  async function handleTest() {
    setTestState({ status: "testing" })
    try {
      const result = await testLLMProviderAction(providerKey, value.apiKey, value.model, value.baseUrl || undefined)
      setTestState({
        status: result.success ? "success" : "error",
        message: result.message,
      })
    } catch (error) {
      setTestState({
        status: "error",
        message: error instanceof Error ? error.message : "Le test a échoué",
      })
    }
  }

  return (
    <Card
      ref={setNodeRef}
      style={{
        transform: transform ? `translateY(${transform.y}px)` : undefined,
        transition,
        opacity: isDragging ? 0.6 : 1,
      }}
      className="flex flex-col gap-2 p-4"
    >
      <div className="flex flex-row items-center gap-2 mb-2">
        {/* Drag handle */}
        <span
          {...attributes}
          {...listeners}
          className="cursor-grab p-1 rounded hover:bg-accent transition inline-flex items-center"
          aria-label="Glisser pour réordonner"
        >
          <GripVertical className="w-5 h-5 text-muted-foreground" />
        </span>
        <span className="font-semibold">{provider.label}</span>
        <span className="text-xs text-muted-foreground">#{idx + 1}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleTest}
          disabled={testState.status === "testing" || !value.model}
          className="ml-auto h-7 text-xs"
        >
          {testState.status === "testing" ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin" /> Test…
            </>
          ) : (
            <>
              <Plug className="w-3 h-3" /> Tester
            </>
          )}
        </Button>
      </div>
      <div className="flex flex-row gap-4 items-center">
        <input
          type="text"
          name={provider.apiKeyName}
          value={value.apiKey}
          onChange={(e) => handleValueChange(provider.key, "apiKey", e.target.value)}
          className="flex-1 border rounded px-2 py-1"
          placeholder={provider.baseUrlName ? "API key (optional)" : "API key"}
        />
        <input
          type="text"
          name={provider.modelName}
          value={value.model}
          onChange={(e) => handleValueChange(provider.key, "model", e.target.value)}
          className="flex-1 border rounded px-2 py-1"
          placeholder="Nom du modèle"
        />
      </div>
      {provider.baseUrlName && (
        <input
          type="text"
          name={provider.baseUrlName}
          value={value.baseUrl}
          onChange={(e) => handleValueChange(provider.key, "baseUrl", e.target.value)}
          className="w-full border rounded px-2 py-1"
          placeholder="Adresse de base (ex. http://localhost:11434/v1)"
        />
      )}
      <div className="flex flex-row items-center gap-2">
        <input
          type="number"
          min={1}
          step={1}
          name={provider.maxConcurrencyName}
          value={value.maxConcurrency}
          onChange={(e) => handleValueChange(provider.key, "maxConcurrency", e.target.value)}
          className="w-20 border rounded px-2 py-1"
        />
        <span className="text-xs text-muted-foreground">
          Analyses en parallèle pour « Tout analyser » (1 = sûr ; à augmenter seulement si ton serveur suit)
        </span>
      </div>
      {testState.status === "success" && (
        <p className="text-sm text-green-600 flex flex-row items-center gap-1">
          <CircleCheckBig className="w-4 h-4 flex-shrink-0" /> {testState.message}
        </p>
      )}
      {testState.status === "error" && (
        <p className="text-sm text-red-500 flex flex-row items-start gap-1">
          <X className="w-4 h-4 flex-shrink-0 mt-0.5" /> {testState.message}
        </p>
      )}
      {provider.apiDoc && (
        <small className="text-muted-foreground">
          Clé disponible sur{" "}
          <a href={provider.apiDoc} target="_blank" className="underline">
            {provider.apiDocLabel}
          </a>
        </small>
      )}
    </Card>
  )
}
