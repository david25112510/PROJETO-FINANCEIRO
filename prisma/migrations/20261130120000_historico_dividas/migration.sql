CREATE TABLE "historico_dividas" (
  "id" TEXT NOT NULL,
  "dividaId" TEXT NOT NULL,
  "saldoAnterior" DECIMAL(12,2),
  "saldoAtual" DECIMAL(12,2) NOT NULL,
  "tipo" TEXT NOT NULL,
  "observacao" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "historico_dividas_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "historico_dividas_dividaId_fkey" FOREIGN KEY ("dividaId") REFERENCES "dividas"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "historico_dividas_dividaId_createdAt_idx" ON "historico_dividas"("dividaId", "createdAt");
-- Preserve the current known balance; do not invent historical payments.
INSERT INTO "historico_dividas" ("id", "dividaId", "saldoAtual", "tipo", "observacao")
SELECT 'inicial_' || "id", "id", "valorAtual", 'INICIAL', 'Saldo existente no início do acompanhamento.' FROM "dividas";
