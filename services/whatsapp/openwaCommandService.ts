import type { Prisma } from "@prisma/client";
import { interpretarMensagem } from "./mensagemParserService";
import { variantesNumeroWhatsapp } from "./numeroWhatsapp";
import type { MensagemOpenWA } from "./openwaWebhook";
import { formatarMoeda } from "@/lib/format";

const AJUDA = 'Comandos: "gastei 50 no mercado", "recebi 1000 de salário", "saldo" e "ajuda". Use valores sem separador de milhar.';

/** Executado dentro da transação do recibo: falhas revertem também o lançamento e a auditoria. */
export async function executarComandoOpenWA(tx: Prisma.TransactionClient, mensagem: MensagemOpenWA) {
  const { numero, texto } = mensagem;
  const telefones = await tx.telefoneWhatsapp.findMany({ where: { numero: { in: variantesNumeroWhatsapp(numero) }, ativo: true } });
  // Dados antigos com e sem '+' podem colidir: nunca escolher um usuário arbitrariamente.
  if (telefones.length !== 1) return { resposta: null, userId: null };
  const telefone = telefones[0];
  const userId = telefone.userId;
  let resposta: string;
  let sucesso = false;
  let entidade: string | undefined;
  let entidadeId: string | undefined;
  let intencao: string = "VERIFICACAO";

  if (!telefone.verificado) {
    const agora = new Date();
    // A condição é reavaliada no UPDATE: código expirado/substituído não confirma o vínculo.
    const atualizado = await tx.telefoneWhatsapp.updateMany({
      where: { id: telefone.id, verificado: false, codigoVerificacao: texto.toUpperCase(), codigoExpiraEm: { gt: agora } },
      data: { verificado: true, codigoVerificacao: null, codigoExpiraEm: null },
    });
    sucesso = atualizado.count === 1;
    resposta = sucesso ? "Número vinculado! Agora envie receitas e despesas por aqui." : "Código inválido ou expirado. Gere outro no FinanceOps.";
    if (sucesso) await tx.auditLog.create({ data: { userId, action: "WHATSAPP_VINCULADO", entity: "TelefoneWhatsapp", entityId: telefone.id } });
  } else {
    const comando = interpretarMensagem(texto);
    intencao = comando.tipo;
    resposta = AJUDA;
    if (comando.tipo === "REGISTRAR_DESPESA" || comando.tipo === "REGISTRAR_RECEITA") {
      // Evita que o parser simplificado interprete 1.000,00 como 1 ou trunque centavos.
      const valorTexto = texto.match(/\d[\d.,]*/)?.[0] ?? "";
      if (/-\s*\d/.test(texto) || !/^\d+(?:[.,]\d{1,2})?$/.test(valorTexto) || !Number.isFinite(comando.valor) || comando.valor >= 1e10 || comando.descricao.length < 2 || comando.descricao.length > 120) {
        resposta = 'Valor ou descrição inválidos. Exemplo: "gastei 1000,50 no mercado" (sem separador de milhar).';
      } else {
        const data = { userId, descricao: comando.descricao, valor: comando.valor, data: new Date(), recorrente: false };
        const receita = comando.tipo === "REGISTRAR_RECEITA";
        const criado = receita ? await tx.receita.create({ data }) : await tx.despesa.create({ data });
        entidade = receita ? "Receita" : "Despesa";
        entidadeId = criado.id;
        await tx.auditLog.create({ data: { userId, action: "CREATE", entity: entidade, entityId: criado.id, metadata: { origem: "openwa", evento: mensagem.chave } } });
        resposta = `${entidade} registrada: ${formatarMoeda(comando.valor)} em "${comando.descricao}".`;
        sucesso = true;
      }
    } else if (comando.tipo === "CONSULTAR_SALDO") {
      const agora = new Date();
      const where = { userId, data: { gte: new Date(agora.getFullYear(), agora.getMonth(), 1), lt: new Date(agora.getFullYear(), agora.getMonth() + 1, 1) } };
      const receitas = await tx.receita.aggregate({ where, _sum: { valor: true } });
      const despesas = await tx.despesa.aggregate({ where, _sum: { valor: true } });
      const compras = await tx.compra.aggregate({ where, _sum: { valor: true } });
      const entrada = Number(receitas._sum.valor ?? 0);
      const saida = Number(despesas._sum.valor ?? 0) + Number(compras._sum.valor ?? 0);
      resposta = `Saldo do mês: ${formatarMoeda(entrada - saida)} (receitas ${formatarMoeda(entrada)}, despesas ${formatarMoeda(saida)}).`;
      sucesso = true;
    } else { sucesso = comando.tipo === "AJUDA"; }
  }
  await tx.mensagemWhatsapp.create({ data: { userId, numero, direcao: "ENTRADA", conteudo: telefone.verificado ? texto : "[verificação de vínculo]", intencao, processadoComSucesso: sucesso, entidadeCriadaTipo: entidade, entidadeCriadaId: entidadeId } });
  return { resposta, userId };
}
