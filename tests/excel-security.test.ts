import assert from "node:assert/strict";
import { it } from "node:test";
import { unzipSync, strFromU8 } from "fflate";
import { gerarExcelRelatorio } from "@/services/relatorios/exportarExcelService";

it("Excel preserva três abas, valores e texto externo sem executar fórmulas", async () => {
  const buffer = await gerarExcelRelatorio({
    periodo: { dataInicio: "2026-01-01", dataFim: "2026-12-31", totalReceitas: 100, totalDespesas: 29.9, saldo: 70.1 },
    comparacao: { dataInicio: "2025-01-01", dataFim: "2025-12-31", totalReceitas: 80, totalDespesas: 20, saldo: 60, variacaoReceitas: 25, variacaoDespesas: null, variacaoSaldo: 16.83 },
    receitasPorCategoria: [{ categoriaId: "a", nome: '=HYPERLINK("https://example.invalid")', cor: "#000000", total: 100 }],
    despesasPorCategoria: [{ categoriaId: "b", nome: "Assinatura & serviços", cor: "#000000", total: 29.9 }],
    serieMensal: [{ ano: 2026, mes: 1, receitas: 100, despesas: 29.9, saldo: 70.1 }],
  });
  assert.ok(buffer.length > 1000);
  const files = unzipSync(buffer);
  const workbook = strFromU8(files["xl/workbook.xml"]);
  for (const nome of ["Resumo", "Por Categoria", "Série Mensal"]) assert.ok(workbook.includes(nome));
  const xml = Object.entries(files).filter(([p]) => p.endsWith(".xml")).map(([,v]) => strFromU8(v)).join("\n");
  assert.ok(xml.includes("HYPERLINK"));
  assert.ok(xml.includes("29.9"));
  assert.ok(!/<f[ >]/.test(xml));
  assert.ok(xml.includes("Assinatura &amp; serviços"));
});
