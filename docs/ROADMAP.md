# Análise e roadmap do FinanceOps

Revisão inicial realizada em 11 de setembro de 2026 sobre arquitetura, segurança,
experiência, domínio financeiro, testes e prontidão para publicação.
Atualização geral em 27 de novembro de 2026, com verificação do GitHub e da produção.

## Incremento OpenWA — 27 de novembro de 2026

Implementado adaptador de envio e webhook OpenWA separado, validação HMAC e
de sessão, filtro de mensagens próprias/grupos/mídias, normalização de telefone,
recibo persistido com lançamento e auditoria atômicos, resposta recuperável e
tela de vínculo com link para o número do bot. O CI agora provisiona PostgreSQL
para testar concorrência e rollback desse fluxo. Instruções e arquivos de
instalação estão em `docs/PUBLICACAO.md` e `deploy/openwa/`.

A ativação real ainda depende de servidor OpenWA, domínio, pareamento por QR,
variáveis na Vercel e teste com o número do proprietário. As observações abaixo
sobre ausência de provedor e CI sem banco descrevem a revisão anterior a este
incremento. A transação foi adicionada ao fluxo OpenWA; as demais operações
financeiras e o webhook Meta legado continuam com as limitações documentadas.

## Verificação de 27 de novembro de 2026

- Após `git fetch origin`, `master` local e `origin/master` estavam no commit
  `acd6741d39da6976eb8d45423615a562edb6e90a`, sem commits divergentes ou alterações locais.
- Os cinco últimos pipelines do GitHub Actions estavam concluídos com sucesso.
  O [pipeline do último commit](https://github.com/david25112510/PROJETO-FINANCEIRO/actions/runs/44436385414)
  executou lint, testes e build. O status Vercel do mesmo commit também era `success`.
  Os commits `392327c` e `8c38ca8` também tinham status Vercel `success`.
- Na verificação local, lint passou e os 31 testes existentes passaram. O Node.js
  não estava no PATH do terminal; foi usado o runtime Node 24.22.1 disponível na
  máquina, sem alterar a instalação do projeto ou a configuração global.
- O build local inicialmente falhou porque o cliente Prisma gerado não continha
  `PasswordResetToken`. Após `prisma generate`, o build de produção passou,
  incluindo TypeScript e geração de 53 páginas. Não foram aplicadas migrações
  nem feitas alterações nos dados do banco nesta revisão.
- Em produção, `/api/health` retornou HTTP 200 com `status: ok` e `database: ok`.
  `/login`, `/criar-conta`, `/recuperar-senha` e `/recuperar-senha/redefinir`
  retornaram HTTP 200; `/dashboard` sem sessão retornou 307 e
  `/api/v1/receitas` sem sessão retornou 401.
- Essas verificações não comprovam entrega de e-mail, configuração de variáveis
  na Vercel, aplicação de todas as migrações, restauração de backups ou os fluxos
  financeiros autenticados. O health check executa somente `SELECT 1`.

### Commits recentes

| Commit | Mudança | Avaliação |
| --- | --- | --- |
| `acd6741` (18/11) | Recuperação de senha por e-mail | Token aleatório armazenado como hash, validade de 30 minutos, consumo e revogação de sessões em transação. Faltam testes dedicados e validação da entrega pelo Resend. |
| `392327c` (18/11) | Cadastro público com login automático | Funcionalidade implementada, sem confirmação de e-mail. Cadastro, auditoria e criação de sessão não formam uma única operação atômica. |
| `8c38ca8` (13/09) | Simplificação do dashboard | Mudança visual; não altera o modelo de saldo. |
| `adf356d` (13/09) | Estilo visual com profundidade | Mudanças em CSS e componentes; falta validação visual automatizada e acessibilidade por teclado. |
| `911e4c9` (13/09) | Modais renderizados via portal | Resolve sobreposição com o shell. O modal ainda não implementa contenção e restauração de foco. |

### Ordem recomendada para o próximo ciclo

0. Atualizar e validar dependências: `npm audit --json` apontou 22 pacotes
   sinalizados (1 crítico, 11 altos e 10 moderados), incluindo Next.js 16.3.5,
   Zod, Prisma e dependências transitivas. A severidade é a do relatório, não
   uma comprovação de exploração no aplicativo. O Next.js recebeu alertas
   posteriores à correção de setembro. Não aplicar `npm audit fix --force`
   indiscriminadamente: a sugestão para ExcelJS envolve mudança incompatível.
1. Proteger pagamentos, aportes e quitações contra atualizações concorrentes,
   incluindo auditoria na mesma transação. Os serviços atuais calculam o novo
   saldo depois de uma leitura e depois gravam o valor absoluto.
2. Criptografar segredos TOTP, armazenar hashes dos códigos de backup e consumi-los
   atomicamente. A redefinição de senha também deve invalidar logins 2FA pendentes;
   hoje `passwordResetTokenRepository.resetPassword` revoga sessões, mas não
   remove registros de `LoginPendente`.
3. Usar limitação de tentativas compartilhada. `lib/rateLimit.ts` mantém um `Map`
   por processo, que não garante um limite global entre instâncias da Vercel.
4. Adicionar testes de integração com PostgreSQL para cadastro, recuperação,
   sessões, isolamento entre usuários e concorrência financeira. Os dois commits
   de autenticação de novembro não adicionaram testes. O CI não provisiona banco.
5. Validar Resend com uma conta controlada, monitorar disponibilidade e falhas de
   envio e realizar um teste de restauração em banco separado. Garantir isolamento
   entre produção e previews antes de habilitar migrações em previews.
6. Consolidar contas financeiras, razão de movimentações e conciliação; depois
   ampliar integrações e relatórios. O saldo do dashboard não é saldo bancário:
   agrega receitas, despesas e compras do período.

Esta atualização documenta a revisão; não implementa as correções acima nem
substitui uma auditoria completa de segurança ou testes de ponta a ponta.

## Estado atual

O produto já tem uma base funcional ampla. A separação entre páginas, serviços
e repositórios é consistente, as rotas filtram dados pelo usuário e as entradas
são validadas com Zod. As telas principais funcionam em desktop e celular, a
compilação de produção passa e não há erros de lint.

O projeto ainda deve ser tratado como beta privado. Ele controla fluxo de caixa,
mas ainda não possui contas bancárias ou reconciliação de saldo. Open Finance e
WhatsApp expõem a experiência planejada, porém não têm provedores reais.

## Incremento de segurança concluído

- atualização do Next.js para uma versão que corrige duas vulnerabilidades críticas;
- fim do ciclo de redirecionamento causado por cookie de sessão inválido;
- validação de destino após login para impedir redirecionamento externo;
- remoção de páginas autenticadas do cache do PWA e expiração do cache antigo;
- liberação restrita do manifest, service worker, página offline e ícones para
  permitir a instalação da PWA sem tornar dados financeiros públicos;
- alinhamento das versões do Prisma e atualização da documentação de instalação.

## Prioridade 1 — preparar um beta seguro

1. Criptografar o segredo TOTP em repouso e armazenar códigos de backup apenas
   como hashes de uso único.
2. Tornar auditoria e mutações financeiras atômicas com transações no banco.
3. Substituir rate limit e cache em memória por armazenamento compartilhado antes
   de executar mais de uma instância.
4. Definir proxies confiáveis antes de usar `x-forwarded-for` para bloqueio e
   auditoria; hoje o cabeçalho pode ser falsificado fora de uma borda controlada.
5. Criar testes de integração para autenticação, isolamento entre usuários,
   pagamentos, aportes, importação e exportação.
6. Adicionar auditoria de dependências ao pipeline de CI; lint, testes e build
   já são executados pelo GitHub Actions.

## Prioridade 2 — consolidar o modelo financeiro

1. Criar contas financeiras (corrente, poupança, dinheiro e investimento), saldo
   inicial, transferências e conciliação.
2. Definir duas visões: competência, pela data da compra, e caixa, pela data do
   pagamento da fatura. O dashboard atual usa a data da compra.
3. Registrar histórico de aportes, pagamentos de dívidas e parcelas de
   financiamentos, ligando cada evento ao fluxo de caixa.
4. Estender recorrências automaticamente; hoje são criadas somente 12 ocorrências.
5. Padronizar cálculos monetários em centavos inteiros ou Decimal de ponta a ponta
   para reduzir risco de arredondamento concorrente.
6. Adicionar orçamento mensal por categoria e alertas de limite.

## Prioridade 3 — completar a experiência

1. Cadastro público de contas implementado em `/criar-conta`; gestão de perfil,
   usuários e categorias continua pendente.
2. Melhorar estados vazios com ações claras e onboarding inicial.
3. Adicionar filtros globais de período e contas ao dashboard.
4. Recuperação de senha por e-mail implementada via Resend; fluxo administrativo
   de convite continua pendente.
5. Conectar um provedor real de Open Finance após definir consentimento, retenção
   e exclusão de dados.
6. Conectar Meta Cloud API ou Twilio ao módulo de WhatsApp.

## Riscos e limites conhecidos

- A auditoria de dependências de 27/11 ampliou o conjunto de alertas: há avisos
  em dependências de execução, incluindo Next.js e Zod, além das ferramentas
  auxiliares. As observações históricas abaixo não substituem essa triagem atual.
- O Prisma mais recente ainda traz alertas em ferramentas auxiliares usadas no
  desenvolvimento. Esses caminhos não fazem parte do servidor PostgreSQL em
  execução, mas devem continuar sendo monitorados.
- ExcelJS mantém uma dependência transitiva antiga de `uuid`; o uso atual não
  chama a API vulnerável de buffer, mas a biblioteca deve ser substituída ou
  atualizada quando houver uma correção compatível.
- Fechamento de fatura, pagamentos, aportes e quitações usam leitura seguida de
  escrita. Requisições simultâneas podem produzir atualização perdida até que as
  operações sejam transacionais.
- Logs de auditoria são gravados depois da mutação. Uma falha intermediária pode
  deixar alteração sem registro ou registro sem a operação completa.

## Próximo incremento recomendado

Criar a camada de contas financeiras e um razão de movimentações. Esse passo dá
uma fonte única para saldos, pagamentos, aportes e transferências, e evita ampliar
o produto sobre um modelo de fluxo de caixa ambíguo. Em paralelo, os testes de
integração de autenticação e isolamento devem entrar no pipeline de CI.
