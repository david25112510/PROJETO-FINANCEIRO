-- Confirmação de e-mail: contas existentes são grandfathered como verificadas
-- (emailVerifiedAt = createdAt); só cadastros novos precisam confirmar.
ALTER TABLE "users" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);
UPDATE "users" SET "emailVerifiedAt" = "createdAt" WHERE "emailVerifiedAt" IS NULL;

CREATE TABLE "email_confirmation_tokens" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "email_confirmation_tokens_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "email_confirmation_tokens_tokenHash_key" ON "email_confirmation_tokens"("tokenHash");
CREATE INDEX "email_confirmation_tokens_userId_idx" ON "email_confirmation_tokens"("userId");
CREATE INDEX "email_confirmation_tokens_expiresAt_idx" ON "email_confirmation_tokens"("expiresAt");
ALTER TABLE "email_confirmation_tokens"
ADD CONSTRAINT "email_confirmation_tokens_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
