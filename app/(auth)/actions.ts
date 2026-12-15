"use server"

import { createUserDefaults, isDatabaseEmpty } from "@/models/defaults"
import { updateSettings } from "@/models/settings"
import { uploadStaticImage } from "@/lib/uploads"
import { getOrCreateSelfHostedUser, updateUser } from "@/models/users"
import path from "path"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

export async function selfHostedGetStartedAction(formData: FormData) {
  const user = await getOrCreateSelfHostedUser()

  if (await isDatabaseEmpty(user.id)) {
    await createUserDefaults(user.id)
  }

  // l'association : nom, adresse, banque, logo (le logo remplace le pictogramme en haut à gauche)
  const texte = (k: string) => String(formData.get(k) ?? "").trim()
  const nom = texte("businessName")
  let logo: string | undefined
  const fichierLogo = formData.get("businessLogo")
  if (fichierLogo instanceof File && fichierLogo.size > 0) {
    const chemin = await uploadStaticImage(user, fichierLogo, "businessLogo.png", 1500, 1500)
    logo = `/files/static/${path.basename(chemin)}`
  }
  await updateUser(user.id, {
    ...(nom && { name: nom, businessName: nom }),
    businessAddress: texte("businessAddress") || null,
    businessBankDetails: texte("businessBankDetails") || null,
    ...(logo && { businessLogo: logo }),
  })

  const apiKeys = [
    "openai_api_key",
    "google_api_key",
    "mistral_api_key",
    "openai_compatible_api_key",
    "openai_compatible_base_url",
  ]

  for (const key of apiKeys) {
    const value = formData.get(key)
    if (value) {
      await updateSettings(user.id, key, value as string)
    }
  }

  // le fournisseur choisi passe en premier ; « aucun » = sans IA, l'ordre reste par défaut
  const choisi = String(formData.get("provider") ?? "")
  const ordre = ["mistral", "openai_compatible", "openai", "google"]
  if (ordre.includes(choisi)) {
    await updateSettings(user.id, "llm_providers", [choisi, ...ordre.filter((p) => p !== choisi)].join(","))
  }

  const defaultCurrency = formData.get("default_currency")
  if (defaultCurrency) {
    await updateSettings(user.id, "default_currency", defaultCurrency as string)
  }

  revalidatePath("/dashboard")
  redirect("/dashboard")
}
