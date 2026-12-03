export const metadata = { title: "Crédits" }

type Ligne = [nom: string, role: string, lien?: string]

const GROUPES: [string, Ligne[]][] = [
  [
    "Conception",
    [["Emilien Colin", "Idée, conception, tests et adaptation pour les associations (Tambour ni Trompette)"]],
  ],
  [
    "Base de l’application",
    [
      [
        "TaxHacker, par Vasily Zubarev (vas3k)",
        "L’application d’origine, licence MIT",
        "https://github.com/vas3k/TaxHacker",
      ],
      ["Soutenir l’auteur de TaxHacker", "Don à vas3k", "https://vas3k.com/donate/"],
    ],
  ],
  [
    "Développement",
    [
      [
        "Claude Code (Anthropic)",
        "Programmation des ajouts : relevés bancaires, règles, membres, traduction…",
        "https://claude.com/claude-code",
      ],
    ],
  ],
  [
    "Lecture des tickets",
    [
      ["Mistral AI", "Lecture rapide des tickets (Mistral Small)", "https://mistral.ai"],
      ["Ollama", "IA installée sur le serveur", "https://ollama.com"],
      ["Qwen2.5-VL (Alibaba)", "Modèle qui lit les images, en local", "https://github.com/QwenLM/Qwen2.5-VL"],
      ["Tesseract OCR", "Texte des tickets pour la recherche", "https://github.com/tesseract-ocr/tesseract"],
      ["LangChain", "Lien avec les fournisseurs d’IA", "https://www.langchain.com"],
      ["Ghostscript, GraphicsMagick, sharp, pdf2pic", "Conversion des PDF et des images"],
    ],
  ],
  [
    "Briques techniques",
    [
      ["Next.js et React", "Le site", "https://nextjs.org"],
      ["PostgreSQL et Prisma", "La base de données", "https://www.prisma.io"],
      ["Tailwind CSS, shadcn/ui, Radix UI", "L’apparence et les composants", "https://ui.shadcn.com"],
      ["Lucide", "Les icônes", "https://lucide.dev"],
      ["dnd-kit, Sonner, react-day-picker, date-fns", "Glisser-déposer, notifications, calendrier, dates"],
      ["swissqrbill, React PDF", "Factures avec QR suisse", "https://github.com/schoero/swissqrbill"],
      ["JSZip, fast-csv", "Sauvegardes et import de relevés"],
      ["rclone", "Synchronisation avec le dossier cloud", "https://rclone.org"],
      ["Docker", "Installation sur le serveur", "https://www.docker.com"],
    ],
  ],
  [
    "Inspirations",
    [
      ["uselayouts", "Menu « bento » et menu d’options animé", "https://uselayouts.com"],
      ["dqnamo", "Références graphiques", "https://dqnamo.com"],
    ],
  ],
]

export default function CreditsPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-6 p-4">
      <header>
        <h2 className="text-3xl font-bold tracking-tight">Crédits</h2>
        <p className="text-muted-foreground">Les personnes et les outils grâce à qui cette application existe.</p>
      </header>
      {GROUPES.map(([titre, lignes]) => (
        <section key={titre} className="flex flex-col gap-2">
          <h3 className="text-lg font-semibold">{titre}</h3>
          <ul className="divide-y rounded-lg border">
            {lignes.map(([nom, role, lien]) => (
              <li
                key={nom}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-sm"
              >
                {lien ? (
                  <a href={lien} target="_blank" rel="noreferrer" className="font-medium underline">
                    {nom}
                  </a>
                ) : (
                  <span className="font-medium">{nom}</span>
                )}
                <span className="text-muted-foreground">{role}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
