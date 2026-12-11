import { z } from "zod";
import { metaRepository } from "@/repositories/metaRepository";
import { categoriaRepository } from "@/repositories/categoriaRepository";
import { prisma } from "@/lib/prisma";
import { calcularSugestaoAporte } from "@/services/metas/sugestaoAporteService";
import { NotFoundError, ValidationError } from "@/lib/errors";


export const criarMetaSchema = z.object({
  nome: z.string().trim().min(2, "Nome deve ter ao menos 2 caracteres.").max(80),
  descricao: z.string().trim().max(500).optional(),
  valorAlvo: z.number().positive("Valor alvo deve ser maior que zero."),
  valorAtual: z.number().nonnegative("Valor já guardado não pode ser negativo.").optional(),
  dataAlvo: z.coerce.date(),
  categoriaId: z.string().min(1).nullable().optional(),
});

export type CriarMetaDto = z.infer<typeof criarMetaSchema>;

export const atualizarMetaSchema = z.object({
  nome: z.string().trim().min(2).max(80).optional(),
  descricao: z.string().trim().max(500).optional(),
  valorAlvo: z.number().positive().optional(),
  dataAlvo: z.coerce.date().optional(),
  categoriaId: z.string().min(1).nullable().optional(),
});

export type AtualizarMetaDto = z.infer<typeof atualizarMetaSchema>;

export const aportarMetaSchema = z.object({
  valor: z.number().finite().positive("Valor deve ser maior que zero.").max(9999999999.99).multipleOf(0.01),
});

export type AportarMetaDto = z.infer<typeof aportarMetaSchema>;

function comProgresso<T extends { valorAlvo: unknown; valorAtual: unknown; dataAlvo: Date }>(meta: T) {
  const valorAlvo = Number(meta.valorAlvo);
  const valorAtual = Number(meta.valorAtual);
  const percentual = valorAlvo > 0 ? Math.min(100, (valorAtual / valorAlvo) * 100) : 0;
  const sugestao = calcularSugestaoAporte(valorAlvo, valorAtual, meta.dataAlvo);

  return { ...meta, valorAlvo, valorAtual, percentual: Math.round(percentual), ...sugestao };
}

async function validarCategoria(userId: string, categoriaId: string | null | undefined) {
  if (!categoriaId) return;
  const categoria = await categoriaRepository.findById(categoriaId, userId);
  if (!categoria) throw new ValidationError("Categoria inválida.");
}



export const metaService = {
  async listar(userId: string) {
    const metas = await metaRepository.findAllForUser(userId);
    return metas.map(comProgresso);
  },

  async buscarPorId(id: string, userId: string) {
    const meta = await metaRepository.findById(id, userId);
    if (!meta) throw new NotFoundError("Meta não encontrada.");
    return comProgresso(meta);
  },

  async criar(userId: string, input: CriarMetaDto) {
    const dados = criarMetaSchema.parse(input);
    await validarCategoria(userId, dados.categoriaId);

    // Mutação e auditoria na mesma transação (item 5 dos críticos).
    const meta = await prisma.$transaction(async (tx) => {
      const criada = await tx.meta.create({ data: { userId, ...dados } });
      await tx.auditLog.create({ data: { userId, action: "CREATE", entity: "Meta", entityId: criada.id } });
      return criada;
    });
    return comProgresso(meta);
  },

  async atualizar(id: string, userId: string, input: AtualizarMetaDto) {
    const dados = atualizarMetaSchema.parse(input);
    await validarCategoria(userId, dados.categoriaId);

    const existente = await metaRepository.findById(id, userId);
    if (!existente) throw new NotFoundError("Meta não encontrada.");

    const atualizada = await prisma.$transaction(async (tx) => {
      const resultado = await tx.meta.update({ where: { id }, data: dados });
      await tx.auditLog.create({ data: { userId, action: "UPDATE", entity: "Meta", entityId: id } });
      return resultado;
    });
    return comProgresso(atualizada);
  },

  async excluir(id: string, userId: string) {
    const existente = await metaRepository.findById(id, userId);
    if (!existente) throw new NotFoundError("Meta não encontrada.");

    await prisma.$transaction(async (tx) => {
      const { count } = await tx.meta.deleteMany({ where: { id, userId } });
      if (count > 0) {
        await tx.auditLog.create({ data: { userId, action: "DELETE", entity: "Meta", entityId: id } });
      }
    });
  },

  async aportar(id: string, userId: string, input: AportarMetaDto) {
    const dados = aportarMetaSchema.parse(input);

    const atualizada = await metaRepository.aportar(id, userId, dados.valor);

    return comProgresso(atualizada);
  },
};
