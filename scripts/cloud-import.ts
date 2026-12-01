// Cron (toutes les 5 min) : relève le dossier d'entrée cloud de chaque utilisateur.
import { releverEntree } from "@/lib/cloud"
import { prisma } from "@/lib/db"

async function main() {
  for (const user of await prisma.user.findMany()) {
    const r = await releverEntree(user)
    if (r.importes || r.refus.length) console.log(`☁️ ${user.email} : ${r.importes} importé(s)`, r.refus)
  }
}

main()
  .catch((e) => {
    console.error("💥 Relevé cloud :", e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
