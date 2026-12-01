ALTER TABLE "compras" ADD COLUMN "valorOriginalCompra" DECIMAL(12,2),
  ADD COLUMN "dataCompra" DATE,
  ADD COLUMN "parcelasPagasAntes" INTEGER NOT NULL DEFAULT 0;
