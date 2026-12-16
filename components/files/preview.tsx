"use client"

import { formatBytes } from "@/lib/utils"
import { File } from "@/prisma/client"
import Image from "next/image"
import Link from "next/link"
import { useState } from "react"

export function FilePreview({ file }: { file: File }) {
  const [isEnlarged, setIsEnlarged] = useState(false)
  const [pages, setPages] = useState(1)

  const fileSize =
    file.metadata && typeof file.metadata === "object" && "size" in file.metadata ? Number(file.metadata.size) : 0

  return (
    <>
      <div className="flex flex-col gap-2 p-4 overflow-hidden">
        <div className="aspect-[3/4]">
          <Image
            src={`/files/preview/${file.id}`}
            alt={file.filename}
            width={300}
            height={400}
            loading="lazy"
            className="w-full h-full object-contain cursor-zoom-in"
            onClick={() => setIsEnlarged(true)}
          />
          {isEnlarged && (
            // toutes les pages l'une sous l'autre ; la page suivante n'apparaît que si la précédente existe
            <div
              className="fixed inset-0 z-50 flex cursor-zoom-out flex-col items-center gap-4 overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
              onClick={() => setIsEnlarged(false)}
            >
              {Array.from({ length: pages }, (_, i) => (
                <figure key={i} className="flex flex-col items-center gap-1">
                  {/* eslint-disable-next-line @next/next/no-img-element -- pages de l'aperçu, chargées à la suite */}
                  <img
                    src={`/files/preview/${file.id}?page=${i + 1}`}
                    alt={`${file.filename}, page ${i + 1}`}
                    className="max-w-[95vw] bg-white object-contain"
                    style={{ maxHeight: "92vh" }}
                    onLoad={() => setPages((n) => (n === i + 1 && n < 20 ? n + 1 : n))}
                    onError={(e) => (e.currentTarget.parentElement!.style.display = "none")}
                  />
                  <figcaption className="text-xs text-white">Page {i + 1}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-2 mt-2 overflow-hidden">
          <h2 className="text-md underline font-semibold overflow-ellipsis">
            <Link href={`/files/download/${file.id}`}>{file.filename}</Link>
          </h2>
          <p className="text-sm overflow-ellipsis">
            <strong>Type :</strong> {file.mimetype}
          </p>
          {/* <p className="text-sm overflow-ellipsis">
            <strong>Envoyé :</strong> {format(file.createdAt, "d MMM yyyy")}
          </p> */}
          <p className="text-sm">
            <strong>Taille :</strong> {formatBytes(fileSize)}
          </p>
        </div>
      </div>
    </>
  )
}
