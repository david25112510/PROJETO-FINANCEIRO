ALTER TABLE "despesas" ADD COLUMN "formaPagamento" TEXT NOT NULL DEFAULT 'NAO_INFORMADO';
CREATE TABLE "pagamentos_fatura" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "faturaId" TEXT NOT NULL,
  "chave" TEXT NOT NULL,
  "valor" DECIMAL(12,2) NOT NULL CHECK ("valor" > 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pagamentos_fatura_faturaId_fkey" FOREIGN KEY ("faturaId") REFERENCES "faturas"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "pagamentos_fatura_chave_key" ON "pagamentos_fatura"("chave");
CREATE INDEX "pagamentos_fatura_faturaId_idx" ON "pagamentos_fatura"("faturaId");
