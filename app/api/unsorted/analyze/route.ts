import { AnalysisResult } from "@/ai/analyze"
import { analyserFichier } from "@/ai/analyze-file"
import { ActionState } from "@/lib/actions"
import { getSession, isAiBalanceExhausted, isSubscriptionExpired } from "@/lib/auth"
import { getFileById } from "@/models/files"
import { getUserById } from "@/models/users"
import { NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session || !session.user) {
    return NextResponse.json<ActionState<AnalysisResult>>({ success: false, error: "Accès refusé" }, { status: 401 })
  }

  const user = await getUserById(session.user.id)
  if (!user) {
    return NextResponse.json<ActionState<AnalysisResult>>(
      { success: false, error: "Utilisateur introuvable" },
      { status: 404 }
    )
  }

  let fileId: unknown
  try {
    const body = await request.json()
    fileId = body?.fileId
  } catch {
    return NextResponse.json<ActionState<AnalysisResult>>(
      { success: false, error: "Invalid request body" },
      { status: 400 }
    )
  }

  if (typeof fileId !== "string" || fileId.length === 0) {
    return NextResponse.json<ActionState<AnalysisResult>>(
      { success: false, error: "fileId is required" },
      { status: 400 }
    )
  }

  const file = await getFileById(fileId, user.id)
  if (!file) {
    return NextResponse.json<ActionState<AnalysisResult>>(
      { success: false, error: "Fichier introuvable" },
      { status: 404 }
    )
  }

  if (isAiBalanceExhausted(user)) {
    return NextResponse.json<ActionState<AnalysisResult>>(
      {
        success: false,
        error: "Plus de crédit d’analyse IA",
      },
      { status: 402 }
    )
  }

  if (isSubscriptionExpired(user)) {
    return NextResponse.json<ActionState<AnalysisResult>>(
      {
        success: false,
        error: "Abonnement expiré",
      },
      { status: 402 }
    )
  }

  const results = await analyserFichier(user, file)

  const isRateLimited = !results.success && /\(HTTP 429\)/.test(results.error || "")
  return NextResponse.json(results, { status: isRateLimited ? 429 : 200 })
}
