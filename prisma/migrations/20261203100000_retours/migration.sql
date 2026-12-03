CREATE TABLE "retours" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "type" TEXT NOT NULL,
    "nom" TEXT,
    "message" TEXT NOT NULL,
    "page" TEXT,
    "traite" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "retours_pkey" PRIMARY KEY ("id")
);
