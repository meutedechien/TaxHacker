CREATE TABLE "membres" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "nom" TEXT NOT NULL,
    "jeton" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "membres_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "membres_jeton_key" ON "membres"("jeton");
ALTER TABLE "membres" ADD CONSTRAINT "membres_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "transactions" ADD COLUMN "membre_id" UUID, ADD COLUMN "a_rembourser" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "rembourse_le" TIMESTAMP(3);
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_membre_id_fkey" FOREIGN KEY ("membre_id") REFERENCES "membres"("id") ON DELETE SET NULL ON UPDATE CASCADE;
