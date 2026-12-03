import { spawn } from "child_process"
import type { AnalyzeAttachment } from "@/ai/attachments"

// OCR_TEXT_MODE=true : on lit les pages avec Tesseract et on envoie du TEXTE au modèle,
// au lieu des images. Permet un petit modèle texte local (ex. qwen2.5:7b sur Ollama, sans GPU).
export const OCR_TEXT_MODE = process.env.OCR_TEXT_MODE === "true"
const OCR_LANGS = process.env.OCR_LANGS || "fra+deu+eng"

function tesseract(image: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn("tesseract", ["stdin", "stdout", "-l", OCR_LANGS, "--psm", "4"])
    let out = ""
    let err = ""
    p.stdout.on("data", (d) => (out += d))
    p.stderr.on("data", (d) => (err += d))
    p.on("error", reject)
    p.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`tesseract: ${err.trim()}`))))
    p.stdin.end(image)
  })
}

export async function attachmentsToText(attachments: AnalyzeAttachment[]): Promise<string> {
  const pages = await Promise.all(attachments.map((a) => tesseract(Buffer.from(a.base64, "base64"))))
  return pages
    .map((t, i) => `--- Page ${i + 1} (texte lu par OCR, peut contenir des erreurs) ---\n${t.trim()}`)
    .join("\n\n")
}
