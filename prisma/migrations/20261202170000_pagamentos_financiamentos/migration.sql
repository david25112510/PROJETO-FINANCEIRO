CREATE TABLE "pagamentos_financiamentos" (
"id" TEXT PRIMARY KEY, "financiamentoId" TEXT NOT NULL, "numero" INTEGER NOT NULL CHECK ("numero" BETWEEN 1 AND 600),
"valorPrevisto" DECIMAL(12,2) NOT NULL, "despesaId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
FOREIGN KEY ("financiamentoId") REFERENCES "financiamentos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
FOREIGN KEY ("despesaId") REFERENCES "despesas"("id") ON DELETE RESTRICT ON UPDATE CASCADE);
CREATE UNIQUE INDEX "pagamentos_financiamentos_despesaId_key" ON "pagamentos_financiamentos"("despesaId");
CREATE UNIQUE INDEX "pagamentos_financiamentos_financiamentoId_numero_key" ON "pagamentos_financiamentos"("financiamentoId", "numero");
