ALTER TABLE "users" ADD COLUMN "ultimoTotpStep" INTEGER;
ALTER TABLE "pagamentos_despesas_fixas" ALTER COLUMN "despesaId" DROP NOT NULL;
ALTER TABLE "pagamentos_despesas_fixas" ADD COLUMN "compraId" TEXT;
CREATE UNIQUE INDEX "pagamentos_despesas_fixas_compraId_key" ON "pagamentos_despesas_fixas"("compraId");
ALTER TABLE "pagamentos_despesas_fixas" ADD CONSTRAINT "pagamentos_despesas_fixas_compraId_fkey" FOREIGN KEY ("compraId") REFERENCES "compras"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pagamentos_despesas_fixas" ADD CONSTRAINT "pagamento_fixa_um_lancamento" CHECK (("despesaId" IS NOT NULL)::int + ("compraId" IS NOT NULL)::int = 1);
CREATE TABLE "importacao_eventos" ("userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "chave" TEXT NOT NULL, PRIMARY KEY ("userId", "chave"));
CREATE TABLE "rate_limit_buckets" ("chave" TEXT PRIMARY KEY, "total" INTEGER NOT NULL, "expiraEm" TIMESTAMPTZ NOT NULL);
CREATE INDEX "rate_limit_expira_idx" ON "rate_limit_buckets"("expiraEm");
