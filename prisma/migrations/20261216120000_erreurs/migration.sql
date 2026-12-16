-- erreur signalée sur une transaction : commentaire, rectifiée ou non, transaction qui la corrige
ALTER TABLE "transactions" ADD COLUMN "erreur" TEXT;
ALTER TABLE "transactions" ADD COLUMN "erreur_corrigee" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "transactions" ADD COLUMN "correction_id" UUID;
