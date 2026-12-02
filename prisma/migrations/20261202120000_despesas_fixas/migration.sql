CREATE TABLE "despesas_fixas" (
  "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "categoriaId" TEXT,
  "descricao" TEXT NOT NULL, "valorPrevisto" DECIMAL(12,2) NOT NULL CHECK ("valorPrevisto" > 0),
  "diaVencimento" INTEGER NOT NULL CHECK ("diaVencimento" BETWEEN 1 AND 31),
  "inicioMes" TEXT NOT NULL, "ativo" BOOLEAN NOT NULL DEFAULT true, "observacoes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("categoriaId") REFERENCES "categorias"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "despesas_fixas_userId_ativo_idx" ON "despesas_fixas"("userId", "ativo");
CREATE TABLE "pagamentos_despesas_fixas" (
  "id" TEXT PRIMARY KEY, "despesaFixaId" TEXT NOT NULL, "competencia" TEXT NOT NULL,
  "valorPrevisto" DECIMAL(12,2) NOT NULL, "vencimento" DATE NOT NULL, "despesaId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("despesaFixaId") REFERENCES "despesas_fixas"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("despesaId") REFERENCES "despesas"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "pagamentos_despesas_fixas_despesaId_key" ON "pagamentos_despesas_fixas"("despesaId");
CREATE UNIQUE INDEX "pagamentos_despesas_fixas_despesaFixaId_competencia_key" ON "pagamentos_despesas_fixas"("despesaFixaId", "competencia");
