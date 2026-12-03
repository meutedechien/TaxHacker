import { ChatOpenAI } from "@langchain/openai"
import { ChatGoogleGenerativeAI } from "@langchain/google-genai"
import { ChatMistralAI } from "@langchain/mistralai"
import { BaseMessage, HumanMessage } from "@langchain/core/messages"
import type { AnalyzeAttachment } from "@/ai/attachments"
import { OCR_TEXT_MODE, attachmentsToText } from "@/ai/ocr"
import sharp from "sharp"

export type LLMProvider = "openai" | "google" | "mistral" | "openai_compatible"

export interface LLMConfig {
  provider: LLMProvider
  apiKey: string
  model: string
  baseUrl?: string
  maxConcurrency?: number
}

export interface LLMSettings {
  providers: LLMConfig[]
}

export interface LLMRequest {
  prompt: string
  schema?: Record<string, unknown>
  attachments?: AnalyzeAttachment[]
}

export interface LLMResponse {
  output: Record<string, string>
  tokensUsed?: number
  provider: LLMProvider
  error?: string
}

type LLMModel = ChatOpenAI | ChatGoogleGenerativeAI | ChatMistralAI

type MessageContent = Array<{ type: string; text?: string; image_url?: { url: string } }>

function extractErrorInfo(error: unknown): {
  message: string | undefined
  cause: unknown
  status: number | undefined
  errorBody: unknown
} {
  const obj = error as Record<string, unknown>
  const causeObj = obj?.cause as Record<string, unknown> | undefined
  return {
    message: typeof obj?.message === "string" ? obj.message : undefined,
    cause: obj?.cause,
    status: (obj?.status as number | undefined) ?? (causeObj?.status as number | undefined),
    errorBody: obj?.error,
  }
}

async function requestLLMUnified(config: LLMConfig, req: LLMRequest): Promise<LLMResponse> {
  try {
    const temperature = 0
    let model: LLMModel
    if (config.provider === "openai") {
      model = new ChatOpenAI({
        apiKey: config.apiKey,
        model: config.model,
        temperature: temperature,
      })
    } else if (config.provider === "google") {
      model = new ChatGoogleGenerativeAI({
        apiKey: config.apiKey,
        model: config.model,
        temperature: temperature,
      })
    } else if (config.provider === "mistral") {
      model = new ChatMistralAI({
        apiKey: config.apiKey,
        model: config.model,
        temperature: temperature,
      })
    } else if (config.provider === "openai_compatible") {
      model = new ChatOpenAI({
        apiKey: config.apiKey || "not-needed",
        model: config.model,
        temperature: temperature,
        configuration: {
          baseURL: config.baseUrl?.trim(),
        },
        // IA locale (Ollama) : réponse courte en JSON, sinon elle recopie tout le ticket et met des minutes.
        maxTokens: 500,
        modelKwargs: { response_format: { type: "json_object" } },
      })
    } else {
      return {
        output: {},
        provider: config.provider,
        error: "Fournisseur inconnu",
      }
    }

    const messageContent: MessageContent = [{ type: "text", text: req.prompt }]
    const local = config.provider === "openai_compatible"
    let ocrText: string | null = null
    if (local && req.attachments && req.attachments.length > 0) {
      // Le texte complet du document est lu par Tesseract (rapide), pas recopié par l'IA.
      ocrText = await attachmentsToText(req.attachments)
      // Sans GPU, recopier chaque article (items) prend plusieurs minutes : on ne garde que le total.
      const { items: _items, text: _text, ...props } = (req.schema?.properties ?? {}) as Record<string, unknown>
      const shortSchema = { type: "object", properties: props, required: Object.keys(props) }
      const consigne = `Do NOT list the items. Reply ONLY with a JSON object matching this schema:\n${JSON.stringify(shortSchema)}`
      if (OCR_TEXT_MODE) {
        messageContent[0].text = `${req.prompt}\n\nThe document is given below as OCR text, not as an image. ${consigne}\n\n${ocrText}`
      } else {
        // IA qui voit : image réduite à 1000 px (plus grand = beaucoup plus lent, pas plus juste).
        messageContent[0].text = `${req.prompt}\n\n${consigne}`
        for (const att of req.attachments) {
          const jpeg = await sharp(Buffer.from(att.base64, "base64"))
            .resize(1000, 1600, { fit: "inside", withoutEnlargement: true })
            .jpeg({ quality: 85 })
            .toBuffer()
          messageContent.push({
            type: "image_url",
            image_url: { url: `data:image/jpeg;base64,${jpeg.toString("base64")}` },
          })
        }
      }
    } else if (req.attachments && req.attachments.length > 0) {
      const images = req.attachments.map((att) => ({
        type: "image_url",
        image_url: {
          url: `data:${att.contentType};base64,${att.base64}`,
        },
      }))
      messageContent.push(...images)
    }
    const messages: BaseMessage[] = [new HumanMessage({ content: messageContent })]

    let response: Record<string, unknown>
    if (config.provider === "openai_compatible") {
      const raw = await model.invoke(messages)
      const rawContent = raw as { content: string | Array<{ text?: string }> }
      const text =
        typeof rawContent.content === "string"
          ? rawContent.content
          : Array.isArray(rawContent.content)
            ? rawContent.content.map((c: { text?: string }) => c.text || "").join("")
            : ""
      const cleaned = text.replace(/```(?:json)?\s*/g, "").trim()
      // Some openai-compatible models emit raw control chars (e.g. a literal
      // newline) inside JSON string values, which JSON.parse rejects. Replace
      // them with spaces so the value parses (structural whitespace is unaffected).
      response = JSON.parse(cleaned.replace(/[\u0000-\u001F]/g, " "))
    } else {
      const structuredModel = model.withStructuredOutput(req.schema!, { name: "transaction" })
      response = (await structuredModel.invoke(messages)) as Record<string, unknown>
    }

    // Les petits modèles recopient souvent la date telle quelle (31.07.2026, 11.02.26) : on la remet en AAAA-MM-JJ.
    if (typeof response.issuedAt === "string") {
      let issuedAt: string = response.issuedAt
      const m = issuedAt.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/)
      if (m) {
        const year = m[3].length === 2 ? `20${m[3]}` : m[3]
        issuedAt = `${year}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`
      }
      // Année illisible (« 202 ») ou inventée (plus d'un an d'écart) : on met l'année en cours.
      const y = Number(issuedAt.slice(0, 4))
      const now = new Date().getFullYear()
      if (/^\d{4}-\d{2}-\d{2}$/.test(issuedAt) && Math.abs(y - now) > 1) {
        issuedAt = `${now}${issuedAt.slice(4)}`
      }
      response.issuedAt = issuedAt
    }
    // Ticket suisse : le montant « (Euro …) » n'est qu'une conversion, on garde CHF.
    if (typeof response.currencyCode === "string" && /^chf\b/i.test(response.currencyCode.trim())) {
      response.currencyCode = "CHF"
    }

    if (ocrText !== null && req.schema && "text" in ((req.schema.properties as object) ?? {})) {
      response.text = ocrText
    }

    return {
      output: response as Record<string, string>,
      provider: config.provider,
    }
  } catch (error: unknown) {
    const info = extractErrorInfo(error)
    const causeMsg = info.cause instanceof Error ? info.cause.message : info.cause ? String(info.cause) : null
    const status = info.status ? ` (HTTP ${info.status})` : ""
    const body = info.errorBody ? ` ${JSON.stringify(info.errorBody)}` : ""
    const detail = [
      info.message ?? `${config.provider} request failed`,
      causeMsg && causeMsg !== info.message ? `cause: ${causeMsg}` : null,
    ]
      .filter(Boolean)
      .join(" | ")

    console.error(`[${config.provider}] LLM request failed${status}:`, {
      message: info.message,
      status: info.status,
      cause: info.cause ?? undefined,
      ...(info.errorBody ? { body: info.errorBody } : {}),
    })

    const isVisionError =
      detail.includes("content.type") || (detail.includes("image_url") && detail.includes("not supported"))

    const visionHint = isVisionError
      ? " — This model does not support image input. Use a vision-capable model or test the provider in Settings."
      : ""

    const concurrencyHint =
      info.status === 429 && (config.maxConcurrency ?? 1) > 1
        ? " — rate-limited; lower \u201cMax concurrency\u201d for this provider in LLM settings and retry"
        : ""

    return {
      output: {},
      provider: config.provider,
      error: `${detail}${status}${body}${concurrencyHint}${visionHint}`,
    }
  }
}

export interface LLMTestResult {
  success: boolean
  supportsVision: boolean
  message: string
}

const TINY_TEST_IMAGE_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=="

export async function testLLMProvider(config: LLMConfig): Promise<LLMTestResult> {
  try {
    const temperature = 0
    let model: LLMModel
    if (config.provider === "openai") {
      model = new ChatOpenAI({ apiKey: config.apiKey, model: config.model, temperature })
    } else if (config.provider === "google") {
      model = new ChatGoogleGenerativeAI({ apiKey: config.apiKey, model: config.model, temperature })
    } else if (config.provider === "mistral") {
      model = new ChatMistralAI({ apiKey: config.apiKey, model: config.model, temperature })
    } else if (config.provider === "openai_compatible") {
      model = new ChatOpenAI({
        apiKey: config.apiKey || "not-needed",
        model: config.model,
        temperature,
        configuration: { baseURL: config.baseUrl?.trim() },
      })
    } else {
      return { success: false, supportsVision: false, message: `Unknown provider: ${config.provider}` }
    }

    const messages: BaseMessage[] = [
      new HumanMessage({
        content: OCR_TEXT_MODE
          ? [{ type: "text", text: "Reply with the single word: ok" }]
          : [
              { type: "text", text: "Reply with the single word: ok" },
              { type: "image_url", image_url: { url: `data:image/png;base64,${TINY_TEST_IMAGE_BASE64}` } },
            ],
      }),
    ]

    const raw = await model.invoke(messages)
    const rawContent = raw as { content: string | Array<{ text?: string }> }
    const text =
      typeof rawContent.content === "string"
        ? rawContent.content
        : Array.isArray(rawContent.content)
          ? rawContent.content.map((c: { text?: string }) => c.text || "").join("")
          : ""

    return {
      success: true,
      supportsVision: true,
      message: `Model responded: "${text.trim().slice(0, 100)}"`,
    }
  } catch (error: unknown) {
    const causeMsg =
      error instanceof Error && error.cause instanceof Error
        ? error.cause.message
        : (error as Record<string, unknown>)?.cause
          ? String((error as Record<string, unknown>).cause)
          : null
    const errorMsg = error instanceof Error ? error.message : String(error)
    const combined = [errorMsg, causeMsg].filter(Boolean).join(" | ")

    const isVisionRejection =
      combined.includes("content.type") ||
      combined.includes("image_url") ||
      (combined.includes("image") && combined.includes("not supported"))

    if (isVisionRejection) {
      return {
        success: false,
        supportsVision: false,
        message: "Ce modèle ne lit pas les images. Active le mode OCR ou choisis un modèle qui voit.",
      }
    }

    return {
      success: false,
      supportsVision: false,
      message: `Connexion impossible : ${combined}`,
    }
  }
}

export async function requestLLM(settings: LLMSettings, req: LLMRequest): Promise<LLMResponse> {
  let lastError = "Aucune IA configurée : remplis le ticket à la main, ou ajoute une clé dans Réglages → IA"
  for (const config of settings.providers) {
    if (!config.model) {
      console.info("Skipping provider:", config.provider, "(no model)")
      continue
    }
    if (config.provider === "openai_compatible" ? !config.baseUrl : !config.apiKey) {
      console.info("Skipping provider:", config.provider, "(not configured)")
      continue
    }
    console.info("Use provider:", config.provider)

    const response = await requestLLMUnified(config, req)

    if (!response.error) {
      return response
    }
    lastError = response.error
    console.error(response.error)
  }

  return {
    output: {},
    provider: settings.providers[0]?.provider || "openai",
    error: lastError,
  }
}
