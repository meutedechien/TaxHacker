// Analyse d'un fichier côté serveur (bouton « Analyser » et dépôt depuis le téléphone).
import { analyzeTransaction, AnalysisResult } from "@/ai/analyze"
import { loadAttachmentsForAI } from "@/ai/attachments"
import { buildLLMPrompt } from "@/ai/prompt"
import { fieldsToJsonSchema } from "@/ai/schema"
import { ActionState } from "@/lib/actions"
import { DEFAULT_PROMPT_ANALYSE_NEW_FILE } from "@/models/defaults"
import { getCategories } from "@/models/categories"
import { getFields } from "@/models/fields"
import { getProjects } from "@/models/projects"
import { getSettings } from "@/models/settings"
import { updateUser } from "@/models/users"
import { File, User } from "@/prisma/client"

export async function analyserFichier(user: User, file: File): Promise<ActionState<AnalysisResult>> {
  let attachments
  try {
    attachments = await loadAttachmentsForAI(user, file)
  } catch (error) {
    console.error("Impossible de lire les fichiers :", error)
    return { success: false, error: "Failed to retrieve files: " + error }
  }
  const [settings, fields, categories, projects] = await Promise.all([
    getSettings(user.id),
    getFields(user.id),
    getCategories(user.id),
    getProjects(user.id),
  ])
  const prompt = buildLLMPrompt(
    settings.prompt_analyse_new_file || DEFAULT_PROMPT_ANALYSE_NEW_FILE,
    fields,
    categories,
    projects
  )
  const results = await analyzeTransaction(prompt, fieldsToJsonSchema(fields), attachments, file.id, user.id)
  if (results.data?.tokensUsed && results.data.tokensUsed > 0) {
    await updateUser(user.id, { aiBalance: { decrement: 1 } })
  }
  return results
}
