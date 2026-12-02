-- facture pas encore payée (émise : le client nous doit ; reçue : nous devons)
ALTER TABLE "transactions" ADD COLUMN "en_attente" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "transactions" ADD COLUMN "paye_le" TIMESTAMP(3);
