import { prisma } from "@/lib/prisma";
import { dataHojeBrasil } from "@/services/financeiro/saldoService";
import { obterProvedorConfigurado, type ProvedorWhatsApp } from "@/services/whatsapp/whatsappProviderInterface";
import { formatarMoeda } from "@/lib/format";
import { vencimentoFixo } from "./despesaFixaService";
import { deslocarMes, valorFixoNoMes } from "./projecaoFixa";

/** Reserva persistente antes do envio: nunca repete uma tentativa de resultado incerto. */
export async function enviarLembretesFixas(hoje = dataHojeBrasil(), provedor: ProvedorWhatsApp | null = obterProvedorConfigurado()) {
  if (!provedor) return { enviados: 0, falhas: 0, configurado: false };
  const inicio = Date.now();
  let enviados = 0, falhas = 0;
  const fixas = await prisma.despesaFixa.findMany({ where: { ativo: true, lembreteWhatsapp: true, user: { telefoneWhatsapp: { is: { ativo: true, verificado: true } } } }, orderBy: { id: "asc" } });
  const mes = hoje.toISOString().slice(0, 7);
  for (const fixa of fixas) {
    for (const competencia of [mes, deslocarMes(mes, 1)]) {
      if (Date.now() - inicio > 40_000) return { enviados, falhas, configurado: true, incompleto: true };
      const dias = (vencimentoFixo(competencia, fixa.diaVencimento).getTime() - hoje.getTime()) / 86400000;
      if (competencia < fixa.inicioMes || dias < 0 || dias > fixa.lembreteDias) continue;
      const reserva = await prisma.$transaction(async tx => {
        // Mesma trava usada por pagamento/edição; revalida preferências antes de reservar.
        await tx.$queryRaw`SELECT id FROM despesas_fixas WHERE id = ${fixa.id} FOR UPDATE`;
        const f = await tx.despesaFixa.findUnique({ where: { id: fixa.id }, include: { user: { include: { telefoneWhatsapp: true } } } });
        const telefone = f?.user.telefoneWhatsapp;
        if (!f?.ativo || !f.lembreteWhatsapp || !telefone?.ativo || !telefone.verificado || competencia < f.inicioMes) return null;
        const vencimento = vencimentoFixo(competencia, f.diaVencimento);
        const distancia = (vencimento.getTime() - hoje.getTime()) / 86400000;
        if (distancia < 0 || distancia > f.lembreteDias) return null;
        const chave = { despesaFixaId: f.id, competencia };
        if (await tx.pagamentoDespesaFixa.findUnique({ where: { despesaFixaId_competencia: chave } })) return null;
        if (await tx.lembreteDespesaFixa.findUnique({ where: { despesaFixaId_competencia: chave } })) return null;
        const recibo = await tx.lembreteDespesaFixa.create({ data: chave });
        const texto = `FinanceOps • Lembrete de despesa fixa\n${f.descricao}\nPrevisto: ${formatarMoeda(valorFixoNoMes(f, competencia))}\nVencimento: ${vencimento.toISOString().slice(0, 10).split("-").reverse().join("/")}\nRegistre o pagamento em Despesas fixas. Se acabou de pagar, desconsidere. Este lembrete não movimenta seu saldo.`;
        return { id: recibo.id, numero: telefone.numero, texto };
      });
      if (!reserva) continue;
      try {
        await provedor.enviarMensagem(reserva.numero, reserva.texto);
        await prisma.lembreteDespesaFixa.update({ where: { id: reserva.id }, data: { status: "ENVIADO", enviadoEm: new Date() } });
        enviados++;
      } catch {
        // Timeout pode ocorrer depois de o provedor aceitar: não reenviar automaticamente.
        await prisma.lembreteDespesaFixa.update({ where: { id: reserva.id }, data: { status: "NAO_CONFIRMADO" } });
        falhas++;
      }
    }
  }
  return { enviados, falhas, configurado: true };
}
