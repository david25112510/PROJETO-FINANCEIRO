# Publicação para uso pessoal

O FinanceOps foi preparado para ser publicado na Vercel com PostgreSQL no
Neon. O cadastro público está disponível em `/criar-conta`; qualquer pessoa
pode criar uma conta com nome, e-mail e senha forte. Por padrão, o cadastro inicia a sessão automaticamente, sem exigir confirmação de e-mail. Cada usuário acessa os próprios dados financeiros.

## Ambiente de produção

- URL: `https://projeto-financeiro-amber.vercel.app`;
- Vercel: projeto `david25112510/projeto-financeiro`;
- GitHub: `david25112510/PROJETO-FINANCEIRO`, branch `master`;
- Neon: projeto `financeops`, branch `production`, região `aws-sa-east-1`;
- banco: `neondb`.

## 1. Conexões do banco

No painel do Neon, copie duas conexões do mesmo banco:

- `DATABASE_URL`: conexão com pool, cujo endereço contém `-pooler`;
- `DIRECT_URL`: conexão direta, usada apenas para aplicar migrações.

Mantenha essas duas informações apenas nos ambientes protegidos. Nunca as
adicione ao GitHub.

## 2. Variáveis da Vercel

Ao importar o repositório na Vercel, cadastre estas variáveis no ambiente de
produção:

- `DATABASE_URL`;
- `DIRECT_URL`;
- `SESSION_SECRET`, com pelo menos 32 caracteres aleatórios;
- `APP_BASE_URL=https://projeto-financeiro-amber.vercel.app` (para links por e-mail);
- `RESEND_API_KEY`, chave da API do Resend (opcional para envio de e-mails);
- `EMAIL_FROM`, remetente em um domínio verificado no Resend (opcional);
- `REQUIRE_EMAIL_CONFIRMATION=false` (padrão mesmo quando ausente);
- `LOG_LEVEL=info`.

Marque `DATABASE_URL`, `DIRECT_URL`, `SESSION_SECRET` e `RESEND_API_KEY` como variáveis sensíveis.
Não configure `NODE_ENV`: a Vercel define essa variável para o ambiente de
produção. A branch de produção do projeto deve ser `master`.

As variáveis `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD` são
necessárias somente se o usuário inicial for criado pelo seed. Depois, podem
ser removidas da Vercel.

## 3. Primeiro acesso

Antes da publicação, aplique as migrações e crie o usuário inicial em um
ambiente protegido:

```bash
npm run db:deploy
npm run db:seed
```

O seed não possui senha padrão e recusa senhas com menos de 12 caracteres. Se
o e-mail já existir, ele não altera a conta nem a senha. O seed é opcional: uma
conta também pode ser criada pela página pública `/criar-conta`, que exige pelo
menos 8 caracteres, uma letra maiúscula, uma minúscula e um número. O cadastro inicia a sessão e abre o dashboard. As tentativas são limitadas por endereço IP.

## 4. Publicação

Importe o repositório do GitHub como projeto Next.js na Vercel. O comando
`vercel-build` gera o cliente Prisma, aplica migrações pendentes e compila o
aplicativo. Cada atualização enviada à branch `master` gera uma nova versão.

Depois da publicação, confirme:

1. `/api/health` responde com `status: ok`;
2. `/login` abre sem erros;
3. `/criar-conta` abre sem exigir uma sessão;
4. uma conta criada pelo próprio usuário consegue entrar e acessar o dashboard;
5. uma receita de teste pode ser criada e excluída;
6. a autenticação em dois fatores pode ser ativada na página de segurança.

A confirmação obrigatória só é habilitada com `REQUIRE_EMAIL_CONFIRMATION=true`, após configurar e validar o envio. Essa opção também bloqueia usuários existentes ainda não verificados; planeje a transição antes de ativá-la. Nesse modo, valide o recebimento e o consumo único do link. Não crie uma conta de teste em
produção sem um endereço controlado e uma decisão de removê-la depois.

### Recuperação de senha

O link **Esqueci minha senha** aparece na tela `/login`. Para enviar os links,
configure `RESEND_API_KEY` e `EMAIL_FROM` na Vercel, e verifique o domínio do
remetente no Resend. `APP_BASE_URL` define o domínio incluído no e-mail.
Solicitações sempre mostram uma resposta genérica para não revelar se um e-mail
tem conta. O token é armazenado somente como hash, expira em 30 minutos e só
pode ser usado uma vez. Ao redefinir a senha, as sessões anteriores são
revogadas. Sem as variáveis do Resend, a solicitação informa que a recuperação
ainda não está configurada e nenhum e-mail é enviado.

O manifest, o service worker, a página offline e os ícones precisam permanecer
públicos para que a instalação PWA funcione antes e depois do login. O service
worker não armazena respostas de API nem páginas autenticadas no Cache Storage.

## 5. Cópias de segurança

O Neon mantém histórico para restauração instantânea. No plano gratuito, a
janela disponível é de até 6 horas ou 1 GB de alterações, o que ocorrer
primeiro. Planos pagos podem oferecer uma janela maior, mas nenhum upgrade deve
ser feito sem decisão explícita do proprietário.

Procedimento de recuperação:

1. abra o projeto no Neon e acesse **Backup & Restore**;
2. use a consulta temporal para localizar o instante anterior ao problema;
3. restaure primeiro para uma branch separada sempre que a interface oferecer
   essa opção;
4. confira os dados recuperados antes de promover ou copiar qualquer conteúdo;
5. nunca redefina a branch principal sem uma revisão específica do impacto.

Antes de mudanças grandes no banco, crie uma branch temporária de recuperação.
Exporte periodicamente os relatórios financeiros em PDF ou Excel como cópia
adicional dos dados mais importantes.

## 6. Atualizações contínuas

Depois que o repositório estiver conectado à Vercel, cada push para `master`
deve criar um deployment de produção. O GitHub Actions valida lint, testes e
build, enquanto a Vercel executa `vercel-build`, aplica migrations pendentes e
publica a nova versão.

Variáveis do banco de produção não devem ser reutilizadas em deployments de
preview. Se previews forem habilitados no futuro, use uma branch separada do
Neon para evitar que uma migration de teste altere o banco real.

## 7. Remoção do WhatsApp — 23/12/2026

O módulo, seus webhooks, gateway e cron de lembretes foram retirados da aplicação.
As tabelas históricas e as migrações antigas permanecem, marcadas como ignoradas
no Prisma Client, para preservar registros e lançamentos existentes. Nenhuma
migração destrutiva é necessária. Execute `npm ci` para regenerar o cliente.

Após publicar esta versão, remova do ambiente as variáveis `WHATSAPP_*`,
`OPENWA_*` e `CRON_SECRET` (se não utilizado por outro serviço). Desative o
webhook no gateway e encerre o OpenWA/túnel dedicados ao projeto. Isso exige
acesso ao ambiente externo; a remoção do código não desliga serviços já instalados.
Não exclua dados históricos sem uma política de retenção e backup.

## Implantação das correções de segurança e crédito em despesas fixas

As alterações incluem duas migrações adicionais e uma migração de dados MFA.
Não basta publicar somente os arquivos TypeScript. Execute primeiro em homologação.

1. Faça backup verificável do banco e confirme a restauração em ambiente separado.
2. Gere `MFA_ENCRYPTION_KEY` com `openssl rand -hex 32` e guarde em cofre, separada do
   banco e de `SESSION_SECRET`. Configure a mesma chave em todas as instâncias.
   Não use a chave fixa de CI. Perder essa chave impede recuperar as sementes TOTP.
3. Em janela de manutenção, com a versão antiga sem receber escritas de MFA, execute
   `npm ci`, `npm run db:deploy` e `npm run security:migrate-mfa` usando as conexões
   do ambiente escolhido. O comando de MFA cifra sementes legadas, transforma códigos
   de recuperação em hashes e invalida desafios pendentes. É idempotente, não mostra
   segredos e pode ser repetido com a MESMA chave. Código novo recusa sementes sem
   migração; não há fallback que mantenha plaintext em uso.
4. Execute `npm run lint`, `npm test` com `TEST_DATABASE_URL` local isolada,
   `npm run security:audit` e `npm run build`. Publique apenas depois dos resultados.
5. Verifique login normal, 2FA, código de recuperação, reset e troca de senha.
   Cada OTP/código de recuperação pode ser usado somente uma vez; após configurar
   2FA, aguarde o próximo código caso o passo de tempo já tenha sido usado.

### Rate limiting e proxy

Os limites de autenticação agora usam PostgreSQL, compartilhados entre instâncias.
Buckets expirados são eliminados; índices e migrações precisam estar presentes.
Na Vercel, `VERCEL=1` seleciona `x-vercel-forwarded-for`. Fora dela, configure
`TRUST_PROXY_HEADERS=true` apenas atrás de proxy que substitua `x-forwarded-for`
e impeça acesso direto ao servidor. Sem IP confiável, os limites usam um bucket
compartilhado conservador; essa configuração não é adequada para vários usuários.
Verifique, em homologação, dois clientes distintos, spoofing de header e resposta 429.
Proteção de borda/DDoS e limites do provedor continuam necessários.

### Compatibilidade financeira

- Despesas fixas pagas no crédito exigem cartão ativo da mesma conta e viram uma
  compra na fatura do ciclo ATUAL, conforme fechamento do cartão. A data informada
  permanece no lançamento; não é usada para mover a compra para uma fatura antiga.
  Não existe débito de caixa até o pagamento da fatura. Cliques repetidos não criam
  outra compra. Estorno remove a compra e recalcula a fatura; havendo pagamentos
  registrados na fatura, o estorno fica bloqueado para preservar o histórico.
- Importações são atômicas. OFX usa identidade de conta/FITID; CSV usa tipo, data,
  valor, descrição e número de ocorrência de linhas iguais. CSV sem identificador
  bancário continua sem identidade universal entre extratos de contas distintas.
  Lançamentos legados/manuais coincidentes e sem origem verificável causam rejeição
  integral com mensagem de revisão, em vez de duplicação ou descarte silencioso.
  OFX com vários statements/contas é recusado: exporte um arquivo por conta.
  OFX sem ACCTID/FITID utiliza a mesma identificação conservadora de conteúdo do CSV.
- A exportação Excel mantém as abas Resumo, Por Categoria e Série Mensal e os
  valores numéricos. Texto vindo do usuário não é convertido em fórmula.
- `effect`, `minimatch` e `mysql2` possuem overrides para versões corrigidas. Ao atualizar
  Prisma/exportação, repita geração, migrações, testes e auditoria antes de removê-los.

### Controles que exigem operação e governança

A correção do código não comprova firewall, TLS, privilégios do banco, recuperação
de backups, monitoramento de produção, retenção de dados ou atendimento LGPD.
Esses itens do checklist permanecem dependentes do responsável pela implantação.
Defina responsáveis, canal de incidentes e política de privacidade com os dados reais
do tratamento; não publique textos que prometam controles ainda não implementados.
Conserve a chave MFA ao restaurar backups e revogue sessões após incidente confirmado.
