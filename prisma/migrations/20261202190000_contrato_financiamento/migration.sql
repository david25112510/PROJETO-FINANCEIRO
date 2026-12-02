ALTER TABLE "financiamentos" ADD COLUMN "parcelasPagasAntes" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN "valorParcelaContratada" DECIMAL(12,2), ADD COLUMN "dadosContrato" JSONB,
 ADD CONSTRAINT "financiamento_historico_valido" CHECK ("parcelasPagasAntes" BETWEEN 0 AND "numeroParcelas");
CREATE TABLE "parcelas_contrato_financiamento" (
 "id" TEXT PRIMARY KEY, "financiamentoId" TEXT NOT NULL, "numero" INTEGER NOT NULL CHECK ("numero" BETWEEN 1 AND 600),
 "valor" DECIMAL(12,2) NOT NULL CHECK ("valor" > 0), "vencimento" DATE NOT NULL,
 FOREIGN KEY ("financiamentoId") REFERENCES "financiamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE UNIQUE INDEX "parcelas_contrato_financiamento_financiamentoId_numero_key" ON "parcelas_contrato_financiamento"("financiamentoId", "numero");
