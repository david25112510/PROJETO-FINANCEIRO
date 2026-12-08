import { prisma } from "@/lib/prisma";
import { createHash } from "node:crypto";
import { importacaoRepository } from "@/repositories/importacaoRepository";
import { categorizacaoService } from "@/services/inteligencia/categorizacaoService";
import { cache } from "@/lib/cache";
import { ValidationError } from "@/lib/errors";
import { parseOfx } from "@/services/importacao/ofxParser";
import { parseCsv } from "@/services/importacao/csvParser";

export type RelatorioImportacao = {
  id: string;
  totalLidos: number;
  totalImportados: number;
  totalDuplicados: number;
  totalErros: number;
};

const TAMANHO_MAXIMO_BYTES = 2 * 1024 * 1024; // 2MB
const LIMITE_TRANSACOES = 2000;

function assinatura(t: { data: Date; valor: number; descricao: string }): string {
  return `${t.data.toISOString().slice(0, 10)}|${t.valor.toFixed(2)}|${t.descricao.trim().toLowerCase()}`;
}

function detectarFormato(nomeArquivo: string, conteudo: string): "OFX" | "CSV" {
  const extensao = nomeArquivo.split(".").pop()?.toLowerCase();
  if (extensao === "ofx") return "OFX";
  if (extensao === "csv") return "CSV";
  if (/<ofx>/i.test(conteudo) || conteudo.includes("OFXHEADER")) return "OFX";
  return "CSV";
}

function invalidarCacheDashboard(userId: string) {
  cache.invalidatePrefix(`dashboard:${userId}`);
}

export const importacaoService = {
  async importar(userId: string, nomeArquivo: string, conteudo: string): Promise<RelatorioImportacao> {
    if (Buffer.byteLength(conteudo, "utf8") > TAMANHO_MAXIMO_BYTES) {
      throw new ValidationError("Arquivo muito grande (máximo 2MB).", "ARQUIVO_MUITO_GRANDE");
    }

    const formato = detectarFormato(nomeArquivo, conteudo);
    const transacoes = formato === "OFX" ? parseOfx(conteudo) : parseCsv(conteudo);
    const totalLidos = transacoes.length;

    if (totalLidos === 0) {
      throw new ValidationError(
        "Nenhuma transação reconhecida no arquivo. Verifique o formato.",
        "NENHUMA_TRANSACAO_ENCONTRADA",
      );
    }
    if (totalLidos > LIMITE_TRANSACOES) {
      throw new ValidationError(`Arquivo tem mais de ${LIMITE_TRANSACOES} transações.`, "ARQUIVO_COM_MUITAS_LINHAS");
    }

    const datas = transacoes.map((t) => t.data.getTime());
    const dataInicio = new Date(Math.min(...datas));
    const dataFim = new Date(Math.max(...datas));

    // Categorias são preparadas antes da transação; nenhum lançamento existe até a validação terminar.
    const preparadas = await Promise.all(transacoes.map(async t => ({ ...t,
      categoriaId: (await categorizacaoService.sugerir(userId, t.descricao, t.tipo))?.categoriaId ?? null,
    })));
    const resultado = await prisma.$transaction(async tx => {
      // Serializa importações da mesma conta; deduplicação e todos os efeitos fazem parte do commit.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
      const where = { userId, data: { gte: dataInicio, lte: dataFim } };
      const receitas = await tx.receita.findMany({ where });
      const despesas = await tx.despesa.findMany({ where });
      const vinculados = await tx.$queryRaw<{ entidadeId: string | null }[]>`SELECT "entidadeId" FROM importacao_eventos WHERE "userId" = ${userId}`;
      const idsVinculados = new Set(vinculados.map(v => v.entidadeId));
      const semOrigem = new Set([
        ...receitas.filter(t => !idsVinculados.has(t.id)).map(t => "RECEITA|" + assinatura({ ...t, valor: Number(t.valor) })),
        ...despesas.filter(t => !idsVinculados.has(t.id)).map(t => "DESPESA|" + assinatura({ ...t, valor: Number(t.valor) })),
      ]);
      const ocorrencias = new Map<string, number>();
      let totalImportados = 0, totalDuplicados = 0;
      for (const t of preparadas) {
        const assinaturaTipo = t.tipo + "|" + assinatura(t);
        const ocorrencia = (ocorrencias.get(assinaturaTipo) ?? 0) + 1;
        ocorrencias.set(assinaturaTipo, ocorrencia);
        const chave = createHash("sha256").update(t.origemId ? `OFX|${t.tipo}|${t.origemId}` : `${assinaturaTipo}|${ocorrencia}`).digest("hex");
        const inseridos = await tx.$executeRaw`INSERT INTO importacao_eventos ("userId", chave) VALUES (${userId}, ${chave}) ON CONFLICT DO NOTHING`;
        if (!inseridos) { totalDuplicados++; continue; }
        if (semOrigem.has(assinaturaTipo)) throw new ValidationError("O arquivo coincide com lançamentos anteriores sem identificador de origem. Confira o histórico e remova essas linhas do arquivo antes de importar. Nenhum registro foi alterado.");
        const data = { userId, descricao: t.descricao, valor: t.valor, data: t.data, categoriaId: t.categoriaId };
        const criado = t.tipo === "RECEITA" ? await tx.receita.create({ data }) : await tx.despesa.create({ data });
        await tx.$executeRaw`UPDATE importacao_eventos SET "entidadeId" = ${criado.id} WHERE "userId" = ${userId} AND chave = ${chave}`;
        totalImportados++;
      }
      const registro = await tx.importacaoArquivo.create({ data: { userId, nomeArquivo, tipoArquivo: formato, totalLidos, totalImportados, totalDuplicados, totalErros: 0 } });
      await tx.auditLog.create({ data: { userId, action: "IMPORTACAO", entity: "ImportacaoArquivo", entityId: registro.id, metadata: { formato, totalLidos, totalImportados, totalDuplicados } } });
      return { id: registro.id, totalLidos, totalImportados, totalDuplicados, totalErros: 0 };
    }, { timeout: 30000 });
    if (resultado.totalImportados) invalidarCacheDashboard(userId);
    return resultado;
  },

  async historico(userId: string) {
    return importacaoRepository.findAllForUser(userId);
  },
};
