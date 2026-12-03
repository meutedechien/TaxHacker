"use client"

import { useEffect, useState } from "react"

// interrupteur jour / nuit (comme le sélecteur de styles) : classe .dark tout de suite + cookie lu par app/layout.tsx
export function BasculeNuit() {
  const [nuit, setNuit] = useState(false)
  useEffect(() => setNuit(document.documentElement.classList.contains("dark")), [])
  const basculer = () => {
    const n = !nuit
    setNuit(n)
    document.documentElement.classList.toggle("dark", n)
    document.cookie = n ? "th_nuit=1; path=/; max-age=31536000; samesite=lax" : "th_nuit=; path=/; max-age=0"
  }
  return (
    <button
      type="button"
      onClick={basculer}
      role="switch"
      aria-checked={nuit}
      title={nuit ? "Passer en mode jour" : "Passer en mode nuit"}
      className="relative h-[30px] w-[58px] shrink-0 rounded-full border bg-muted"
    >
      <i
        className={`absolute top-[3px] flex h-[22px] w-[22px] items-center justify-center rounded-full bg-primary text-primary-foreground transition-[left] duration-300 ease-[cubic-bezier(.3,1.4,.5,1)] ${nuit ? "left-[calc(100%-25px)]" : "left-[3px]"}`}
      >
        <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          {nuit ? (
            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" fill="currentColor" stroke="none" />
          ) : (
            <>
              <circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4" />
            </>
          )}
        </svg>
      </i>
    </button>
  )
}
