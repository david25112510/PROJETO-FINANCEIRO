import { dividaRepository } from "@/repositories/dividaRepository";
import { simularQuitacao, type ComparativoQuitacao } from "@/services/dividas/simuladorQuitacao";

/**
 * Simulador de quitação sobre as dívidas ativas do usuário (somente leitura).
 * Não altera saldos nem parcelas: apenas projeta cenários a partir do
 * saldo, da taxa e da parcela cadastrados em cada dívida.
 */
export const simuladorService = {
  async simular(userId: string, extra: number): Promise<ComparativoQuitacao> {
    const dividas = await dividaRepository.findAllForUser(userId);
    const ativas = dividas
      .filter((d) => d.status === "ATIVA" && Number(d.valorAtual) > 0)
      .map((d) => ({
        id: d.id,
        descricao: d.descricao,
        credor: d.credor,
        saldo: Number(d.valorAtual),
        taxaMensal: Number(d.taxaJurosMensal),
        valorParcela: d.valorParcela !== null ? Number(d.valorParcela) : null,
        parcelasRestantes: d.parcelasRestantes,
      }));
    return simularQuitacao(ativas, extra);
  },
};
