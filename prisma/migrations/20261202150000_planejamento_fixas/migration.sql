ALTER TABLE "despesas_fixas"
 ADD COLUMN "reajustePercentual" DECIMAL(5,2) NOT NULL DEFAULT 0,
 ADD COLUMN "primeiroReajusteMes" TEXT,
 ADD COLUMN "lembreteWhatsapp" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN "lembreteDias" INTEGER NOT NULL DEFAULT 3,
 ADD CONSTRAINT "fixas_reajuste_valido" CHECK ("reajustePercentual" BETWEEN 0 AND 100),
 ADD CONSTRAINT "fixas_lembrete_dias_valido" CHECK ("lembreteDias" BETWEEN 0 AND 7);
CREATE TABLE "lembretes_despesas_fixas" (
 "id" TEXT PRIMARY KEY, "despesaFixaId" TEXT NOT NULL, "competencia" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'EM_ENVIO', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "enviadoEm" TIMESTAMP(3),
 CONSTRAINT "lembrete_fixa_fk" FOREIGN KEY ("despesaFixaId") REFERENCES "despesas_fixas"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "lembretes_despesas_fixas_despesaFixaId_competencia_key" ON "lembretes_despesas_fixas"("despesaFixaId", "competencia");
