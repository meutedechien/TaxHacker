import { File as PrismaFile, User } from "@/prisma/client"
import { createFile } from "@/models/files"
import { createHash, randomUUID } from "crypto"
import { prisma } from "@/lib/db"
import { mkdir, writeFile } from "fs/promises"
import path from "path"
import sharp from "sharp"
import config from "./config"
import { getStaticDirectory, getUserUploadsDirectory, isEnoughStorageToUploadFile, safePathJoin, unsortedFilePath } from "./files"

export async function uploadStaticImage(
  user: User,
  file: File,
  saveFileName: string,
  maxWidth: number = config.upload.images.maxWidth,
  maxHeight: number = config.upload.images.maxHeight,
  quality: number = config.upload.images.quality
) {
  const uploadDirectory = getStaticDirectory(user)

  if (!isEnoughStorageToUploadFile(user, file.size)) {
    throw Error("Pas assez de place pour envoyer le fichier")
  }

  await mkdir(uploadDirectory, { recursive: true })

  // Get target format from saveFileName extension
  const targetFormat = path.extname(saveFileName).slice(1).toLowerCase()
  if (!targetFormat) {
    throw Error("Target filename must have an extension")
  }

  // Convert image and save to static folder
  const uploadFilePath = safePathJoin(uploadDirectory, saveFileName)
  const arrayBuffer = await file.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)

  const sharpInstance = sharp(buffer).rotate().resize(maxWidth, maxHeight, {
    fit: "inside",
    withoutEnlargement: true,
  })

  // Set output format and quality
  switch (targetFormat) {
    case "png":
      await sharpInstance.png().toFile(uploadFilePath)
      break
    case "jpg":
    case "jpeg":
      await sharpInstance.jpeg({ quality }).toFile(uploadFilePath)
      break
    case "webp":
      await sharpInstance.webp({ quality }).toFile(uploadFilePath)
      break
    case "avif":
      await sharpInstance.avif({ quality }).toFile(uploadFilePath)
      break
    default:
      throw Error(`Unsupported target format: ${targetFormat}`)
  }

  return uploadFilePath
}

export async function ingestUnsortedFile(
  user: User,
  input: { buffer: Buffer; filename: string; mimetype: string; metadata?: Record<string, unknown>; force?: boolean }
): Promise<PrismaFile> {
  if (!isEnoughStorageToUploadFile(user, input.buffer.length)) {
    throw new Error("Pas assez de place pour envoyer le fichier")
  }

  // même fichier (octet pour octet) déjà importé → refus, avec où le retrouver
  const hash = createHash("sha256").update(input.buffer).digest("hex")
  const deja = input.force ? null : await prisma.file.findFirst({ where: { userId: user.id, metadata: { path: ["hash"], equals: hash } } })
  const t = deja
    ? await prisma.transaction.findFirst({ where: { userId: user.id, files: { array_contains: [deja.id] } } })
    : null
  // fichier déjà trié dont la transaction a été supprimée = orphelin, pas un doublon
  if (deja && (t || !deja.isReviewed)) {
    const le = deja.createdAt.toLocaleDateString("fr-CH")
    throw new Error(
      `« ${input.filename} » déjà importé le ${le}` + (t ? ` (transaction « ${t.name || t.merchant} »)` : " (dans À trier)")
    )
  }

  const fileUuid = randomUUID()
  const relativeFilePath = unsortedFilePath(fileUuid, input.filename)
  const fullFilePath = safePathJoin(getUserUploadsDirectory(user), relativeFilePath)

  await mkdir(path.dirname(fullFilePath), { recursive: true })
  await writeFile(fullFilePath, input.buffer)

  return await createFile(user.id, {
    id: fileUuid,
    filename: input.filename,
    path: relativeFilePath,
    mimetype: input.mimetype,
    metadata: { size: input.buffer.length, hash, ...input.metadata },
  })
}
