"use client"

import { useNotification } from "@/app/(app)/context"
import { uploadFilesAction } from "@/app/(app)/files/actions"
import { uploadTransactionFilesAction } from "@/app/(app)/transactions/actions"
import { Button } from "@/components/ui/button"
import { AlertCircle, CloudUpload, Loader2 } from "lucide-react"
import { useParams, useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"

export default function ScreenDropArea({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const { showNotification } = useNotification()
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadError, setUploadError] = useState("")
  const [refuses, setRefuses] = useState<File[]>([])
  const dragCounter = useRef(0)
  const { transactionId } = useParams()

  // page qui a ses propres zones de dépôt (lignes du relevé) : pas de grand cadre « Envoyer »,
  // et on laisse l'événement aller jusqu'à elles ; ailleurs sur la page, le fichier n'est pas ouvert par le navigateur
  const pageAvecDepots = (e: { preventDefault: () => void }) => {
    if (!document.querySelector("[data-depot]")) return false
    e.preventDefault()
    return true
  }

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (pageAvecDepots(e)) return
    e.preventDefault()
    e.stopPropagation()

    // Check if the dragged items are files
    const items = e.dataTransfer.items
    if (!items) return

    let hasFiles = false
    for (const item of items) {
      if (item.kind === "file") {
        hasFiles = true
        break
      }
    }
    if (!hasFiles) return

    dragCounter.current++
    if (dragCounter.current === 1) {
      setIsDragging(true)
    }
  }

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (pageAvecDepots(e)) return
    e.preventDefault()
    e.stopPropagation()
  }

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (pageAvecDepots(e)) return
    e.preventDefault()
    e.stopPropagation()
    dragCounter.current--

    if (dragCounter.current === 0) {
      setIsDragging(false)
    }
  }

  const handleDrop = useCallback(
    async (e: React.DragEvent<HTMLDivElement>) => {
      if (pageAvecDepots(e)) {
        // lâché sur une zone (ligne de relevé, annexes) : elle s'en occupe ; à côté : « À trier », comme ailleurs
        if ((e.target as Element | null)?.closest?.("[data-depot]")) return
        const fichiers = Array.from(e.dataTransfer?.files ?? [])
        if (fichiers.length > 0) await envoyer(fichiers, false)
        return
      }
      e.preventDefault()
      e.stopPropagation()

      // Reset counter and dragging state
      dragCounter.current = 0
      setIsDragging(false)

      const files = Array.from(e.dataTransfer.files ?? [])
      if (files.length > 0) await envoyer(files, false)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transactionId, router, showNotification]
  )

  const envoyer = useCallback(
    async (files: File[], force: boolean) => {
      {
        setIsUploading(true)
        setUploadError("")

        try {
          const formData = new FormData()
          if (transactionId) {
            formData.append("transactionId", transactionId as string)
          }
          for (const f of files) formData.append("files", f)
          if (force) formData.append("force", "1")

          const result = transactionId
            ? await uploadTransactionFilesAction(formData)
            : await uploadFilesAction(formData)

          if (result.success) {
            showNotification({ code: "sidebar.unsorted", message: "new" })
            setTimeout(() => showNotification({ code: "sidebar.unsorted", message: "" }), 3000)
            if (!transactionId) {
              router.push("/unsorted")
            }
          } else {
            setUploadError(result.error ? result.error : "Un problème est survenu…")
            const noms = (result.data as unknown as string[] | null | undefined) ?? []
            setRefuses(files.filter((f) => noms.includes(f.name)))
            if (noms.length < files.length) router.refresh()
          }
        } catch (error) {
          console.error("Upload error:", error)
          setUploadError(error instanceof Error ? error.message : "Un problème est survenu…")
        } finally {
          setIsUploading(false)
        }
      }
    },
    [transactionId, router, showNotification]
  )

  // Add event listeners to document body
  useEffect(() => {
    document.body.addEventListener("dragenter", handleDragEnter as unknown as EventListener)
    document.body.addEventListener("dragover", handleDragOver as unknown as EventListener)
    document.body.addEventListener("dragleave", handleDragLeave as unknown as EventListener)
    document.body.addEventListener("drop", handleDrop as unknown as EventListener)

    return () => {
      document.body.removeEventListener("dragenter", handleDragEnter as unknown as EventListener)
      document.body.removeEventListener("dragover", handleDragOver as unknown as EventListener)
      document.body.removeEventListener("dragleave", handleDragLeave as unknown as EventListener)
      document.body.removeEventListener("drop", handleDrop as unknown as EventListener)
    }
  }, [isDragging, handleDrop])

  return (
    <div className="relative min-h-screen w-full">
      {children}

      {isDragging && (
        <div
          className="fixed inset-0 bg-black/20 backdrop-blur-sm z-50 flex items-center justify-center"
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div className="bg-white dark:bg-gray-800 p-8 rounded-lg shadow-xl text-center">
            <CloudUpload className="h-16 w-16 mx-auto mb-4 text-primary" />
            <h3 className="text-xl font-semibold mb-2">
              {transactionId ? "Drop Files to Add to Transaction" : "Drop Files to Upload"}
            </h3>
            <p className="text-gray-600 dark:text-gray-400">Lâche n’importe où sur l’écran</p>
          </div>
        </div>
      )}

      {isUploading && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="bg-white dark:bg-gray-800 p-8 rounded-lg shadow-xl text-center">
            <Loader2 className="h-16 w-16 mx-auto mb-4 text-primary animate-spin" />
            <h3 className="text-xl font-semibold mb-2">
              {transactionId ? "Adding files to transaction..." : "Envoi…"}
            </h3>
          </div>
        </div>
      )}

      {uploadError && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="bg-white dark:bg-gray-800 p-8 rounded-lg shadow-xl text-center">
            <AlertCircle className="h-16 w-16 mx-auto mb-4 text-red-500" />
            <h3 className="text-xl font-semibold mb-2">Erreur d’envoi</h3>
            <ul className="mb-6 space-y-1 text-left text-gray-600 dark:text-gray-400">
              {uploadError.split("\n").map((l, i) => (
                <li key={i}>• {l}</li>
              ))}
            </ul>
            <div className="flex justify-center gap-2">
              <Button variant="outline" onClick={() => (setUploadError(""), setRefuses([]))}>
                Annuler
              </Button>
              {refuses.length > 0 && (
                <Button
                  onClick={() => {
                    const f = refuses
                    setUploadError("")
                    setRefuses([])
                    envoyer(f, true)
                  }}
                >
                  Importer quand même
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
