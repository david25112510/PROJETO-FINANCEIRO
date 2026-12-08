// Executar em janela de manutenção após backup: npm run security:migrate-mfa
// Sem logs de sementes, códigos ou chaves. A chave deve estar no cofre da implantação.
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { encryptMfa, decryptMfa, hashBackup } from "@/services/auth/mfaCrypto";

async function main() {
  decryptMfa(encryptMfa("key-check"));
  let migrated = 0;
  const users = await prisma.user.findMany({ where: { OR: [{ totpSecret: { not: null } }, { codigosBackup: { isEmpty: false } }] }, select: { id: true } });
  for (const { id } of users) {
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${id} FOR UPDATE`;
      const user = await tx.user.findUniqueOrThrow({ where: { id } });
      const secret = user.totpSecret;
      if (secret?.startsWith("enc:v1:")) decryptMfa(secret);
      await tx.user.update({ where: { id }, data: {
        totpSecret: secret && !secret.startsWith("enc:v1:") ? encryptMfa(secret) : secret,
        codigosBackup: user.codigosBackup.map(c => /^sha256:[a-f0-9]{64}$/.test(c) ? c : hashBackup(id, c)),
      } });
      await tx.loginPendente.deleteMany({ where: { userId: id } });
    });
    migrated++;
  }
  console.log(`MFA protegido em ${migrated} contas. Guarde a chave separadamente dos backups.`);
}
main().catch(() => { console.error("Migração MFA interrompida. Confira chave/configuração; nenhum segredo foi exibido."); process.exitCode = 1; }).finally(() => prisma.$disconnect());
