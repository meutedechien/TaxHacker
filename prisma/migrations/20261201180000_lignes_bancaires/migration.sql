CREATE TABLE "lignes_bancaires" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "compte" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "montant" INTEGER NOT NULL,
    "devise" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "reference" TEXT,
    "empreinte" TEXT NOT NULL,
    "transaction_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "lignes_bancaires_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "lignes_bancaires_user_id_empreinte_key" ON "lignes_bancaires"("user_id", "empreinte");
CREATE INDEX "lignes_bancaires_user_id_date_idx" ON "lignes_bancaires"("user_id", "date");
ALTER TABLE "lignes_bancaires" ADD CONSTRAINT "lignes_bancaires_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lignes_bancaires" ADD CONSTRAINT "lignes_bancaires_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
