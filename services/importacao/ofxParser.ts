import type { TransacaoImportada } from "@/services/importacao/types";
import { ValidationError } from "@/lib/errors";
import { dataEstrita, valorEstrito, validarConteudo, MAX_IMPORT_ROWS } from "./validacao";

function parseDataOfx(bruto: string): Date | null {
  const match = bruto.match(/^(\d{4})(\d{2})(\d{2})/);
  if (!match) return null;
  const [, ano, mes, dia] = match;
  return dataEstrita(Number(ano), Number(mes), Number(dia));
}

/**
 * Extrai transações de um arquivo OFX (extrato bancário). OFX 1.x é SGML
 * (tags de folha nem sempre fecham), então a extração é feita por regex em
 * vez de um parser XML estrito — abordagem padrão para esse formato.
 */
export function parseOfx(conteudo: string): TransacaoImportada[] {
  validarConteudo(conteudo);
  if ((conteudo.match(/<(?:STMTRS|CCSTMTRS)>/gi) ?? []).length > 1 || (conteudo.match(/<ACCTID>/gi) ?? []).length > 1) {
    throw new ValidationError("Importe um extrato OFX por conta e por vez.");
  }
  const blocos = conteudo.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) ?? [];
  if (blocos.length > MAX_IMPORT_ROWS) throw new ValidationError(`Máximo de ${MAX_IMPORT_ROWS} transações.`);
  if ((conteudo.match(/<STMTTRN>/gi) ?? []).length !== blocos.length) throw new ValidationError("OFX com transação incompleta.");
  const conta = ["BANKID", "ACCTID", "ACCTTYPE"].map(tag => conteudo.match(new RegExp(`<${tag}>\\s*([^\\r\\n<]+)`, "i"))?.[1]?.trim() ?? "").join(":");
  const transacoes: TransacaoImportada[] = [];

  for (const bloco of blocos) {
    const dtPosted = bloco.match(/<DTPOSTED>\s*([^\s<\r\n]+)/i)?.[1];
    const trnAmt = bloco.match(/<TRNAMT>\s*([^\s<\r\n]+)/i)?.[1];
    const memo = bloco.match(/<MEMO>\s*([^\r\n<]+)/i)?.[1];
    const name = bloco.match(/<NAME>\s*([^\r\n<]+)/i)?.[1];

    if (!dtPosted || !trnAmt) throw new ValidationError("OFX com data ou valor ausente.");

    const data = parseDataOfx(dtPosted);
    if (!data) throw new ValidationError("OFX com data inválida.");

    const valorNumerico = valorEstrito(trnAmt);
    if (valorNumerico === null) throw new ValidationError("OFX com valor inválido.");

    const descricao = (memo ?? name ?? "Transação importada").trim();
    if (!descricao || descricao.length > 120) throw new ValidationError("OFX com descrição inválida.");
    const fitid = bloco.match(/<FITID>\s*([^\r\n<]+)/i)?.[1]?.trim();

    transacoes.push({
      data,
      descricao,
      valor: Math.abs(valorNumerico),
      tipo: valorNumerico >= 0 ? "RECEITA" : "DESPESA",
      origemId: fitid && /<ACCTID>\s*[^\s<]/i.test(conteudo) ? `${conta}:${fitid}` : undefined,
    });
  }

  return transacoes;
}
