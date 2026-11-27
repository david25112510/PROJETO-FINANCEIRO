CREATE TABLE "eventos_openwa" (
    "chave" TEXT NOT NULL,
    "userId" TEXT,
    "numero" TEXT NOT NULL,
    "resposta" TEXT,
    "respostaEnviadaEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "eventos_openwa_pkey" PRIMARY KEY ("chave")
);
CREATE INDEX "eventos_openwa_userId_idx" ON "eventos_openwa"("userId");
ALTER TABLE "eventos_openwa" ADD CONSTRAINT "eventos_openwa_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
