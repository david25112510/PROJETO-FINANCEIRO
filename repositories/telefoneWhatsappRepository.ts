import { prisma } from "@/lib/prisma";
import type { TelefoneWhatsapp } from "@prisma/client";
import { variantesNumeroWhatsapp } from "@/services/whatsapp/numeroWhatsapp";
import { ValidationError } from "@/lib/errors";

export const telefoneWhatsappRepository = {
  async buscarPorUsuario(userId: string): Promise<TelefoneWhatsapp | null> {
    return prisma.telefoneWhatsapp.findUnique({ where: { userId } });
  },

  async buscarPorNumero(numero: string): Promise<TelefoneWhatsapp | null> {
    const registros = await prisma.telefoneWhatsapp.findMany({ where: { numero: { in: variantesNumeroWhatsapp(numero) } } });
    if (registros.length > 1) throw new ValidationError("Há vínculos conflitantes para este telefone. Solicite a revisão ao administrador.");
    return registros[0] ?? null;
  },

  async iniciarVinculo(
    userId: string,
    numero: string,
    codigoVerificacao: string,
    codigoExpiraEm: Date,
  ): Promise<TelefoneWhatsapp> {
    return prisma.telefoneWhatsapp.upsert({
      where: { userId },
      create: { userId, numero, codigoVerificacao, codigoExpiraEm, verificado: false },
      update: { numero, codigoVerificacao, codigoExpiraEm, verificado: false },
    });
  },

  async confirmarVinculo(id: string): Promise<TelefoneWhatsapp> {
    return prisma.telefoneWhatsapp.update({
      where: { id },
      data: { verificado: true, codigoVerificacao: null, codigoExpiraEm: null },
    });
  },

  async remover(userId: string): Promise<void> {
    await prisma.telefoneWhatsapp.deleteMany({ where: { userId } });
  },
};
