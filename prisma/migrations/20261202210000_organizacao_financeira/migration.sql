CREATE TYPE "GrupoOrcamento" AS ENUM ('NECESSIDADES', 'DESEJOS', 'PRIORIDADES', 'SEM_GRUPO');
ALTER TABLE "categorias" ADD COLUMN "grupoOrcamento" "GrupoOrcamento";
ALTER TABLE "despesas" ADD COLUMN "grupoOrcamento" "GrupoOrcamento";
ALTER TABLE "compras" ADD COLUMN "grupoOrcamento" "GrupoOrcamento";
ALTER TABLE "despesas_fixas" ADD COLUMN "grupoOrcamento" "GrupoOrcamento";
ALTER TABLE "financiamentos" ADD COLUMN "grupoOrcamento" "GrupoOrcamento";
