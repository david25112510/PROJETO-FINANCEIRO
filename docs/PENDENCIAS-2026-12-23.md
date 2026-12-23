# Verificação do projeto — 23/12/2026

## Atualização após implementação

O diagnóstico abaixo registra o estado anterior. Na entrega subsequente foram
corrigidos dependências, datas recorrentes, estado das metas, validação monetária,
cache do dashboard e modais. Após integrar a master atual (tema escuro, calendário, simuladores e token do agente),
a suíte com PostgreSQL passou com 91 testes, sem
falhas ou testes ignorados. Os 2 cenários de navegador passaram (desktop e celular),
incluindo cadastro com entrada automática sem provedor de e-mail, login, 40 passos
de Tab/Shift+Tab, restauração de foco, pagamento/estorno e ausência dos endpoints
retirados. O navegador também verifica criação, uso e revogação do token do agente.
Lint, build e auditoria passaram; a auditoria indicou zero vulnerabilidades.
O módulo WhatsApp foi removido, preservando tabelas históricas ignoradas pelo Prisma Client.

O limite de 12 ocorrências passou a ser explícito na interface. Contas,
transferências, conciliação, aportes integrados ao caixa e Open Finance real
ficaram para outra etapa, por orientação do proprietário. Publicação, entrega
real de e-mail, encerramento do gateway externo e recuperação de produção
continuam dependentes do ambiente. O backlog vigente está em [ROADMAP](ROADMAP.md).

## Diagnóstico original

Revisão local de código, configuração, documentação e validações automatizadas.
Não foram alteradas regras de negócio, dependências ou dados. Não foram consultados
o ambiente publicado, o estado remoto do CI nem o banco de produção. Os achados
abaixo distinguem defeitos, limitações de produto e verificações operacionais.

## Resultado das verificações

| Verificação | Resultado |
| --- | --- |
| `npm run lint` | Aprovado, sem avisos ou erros |
| `npm test` | 65 testes: 54 aprovados, 11 ignorados, nenhuma falha |
| `npm run build` | Aprovado, incluindo TypeScript e geração de 63 páginas |
| `npm audit --json` | Reprovado: 2 pacotes com severidade alta, nenhum crítico |
| Reprodução da recorrência mensal | Confirmado desvio permanente do dia após fevereiro |

Ambiente local: Node 26.15.0; CI configurado com Node 24. A integração com banco
não foi executada: `TEST_DATABASE_URL` não estava definida. O CI já possui serviço
PostgreSQL e aplica migrações; sua existência não comprova a última execução remota.

## P1 — corrigir primeiro

### 1. Resolver alerta de dependência que reprova o critério de CI

- Instalados: Prisma 7.10.1 e dependência transitiva mysql2 3.24.4.
- O audit marca mysql2 e Prisma como altos pela mesma cadeia; não são duas falhas
  independentes. A etapa `security:audit` do workflow usa nível mínimo moderado.
- O advisory informa correção em mysql2 3.25.0. O audit sugere Prisma 8.0.1,
  uma atualização principal que exige avaliação de compatibilidade.
- A aplicação usa PostgreSQL com `@prisma/adapter-pg`; esta revisão não demonstrou
  exposição do servidor ao caminho MySQL afetado.
- Aceite: atualizar a cadeia de forma compatível, validar geração do cliente,
  integrações e build, e obter auditoria aprovada. Não aplicar atualização forçada
  indiscriminadamente.
- Evidências: `package.json`, `package-lock.json`, `.github/workflows/` e
  [advisory GHSA-f763-mv98-7rv9](https://github.com/advisories/GHSA-f763-mv98-7rv9).

### 2. Preservar o dia original das recorrências

- `services/financeiro/recorrenciaService.ts:35-38` calcula cada ocorrência a
  partir da anterior, já ajustada para um mês curto.
- Reprodução executada: mensal a partir de 31/01/2027 produz 31/01, 28/02,
  28/03 e 28/04. O dia 31 não é recuperado nos meses que o permitem.
- Afeta receitas e despesas recorrentes. Os testes atuais de datas verificam
  o helper e parcelamentos, mas não essa sequência de recorrência.
- Aceite: ancorar cada ocorrência na data original, respeitar o último dia quando
  necessário e cobrir meses curtos, ano bissexto e demais frequências.

## P2 — consistência e qualidade

### 3. Recalcular o estado das metas ao editar o valor-alvo

- `services/metas/metaService.ts:78-90` atualiza os campos recebidos sem recalcular
  `status` e `dataConclusao`.
- Pelo fluxo do código, elevar o alvo de uma meta concluída mantém seu estado
  concluído; `repositories/metaRepository.ts:27` bloqueia novos aportes nesse estado.
  Reduzir o alvo abaixo do acumulado também não conclui imediatamente a meta.
- Achado por inspeção; não reproduzido com banco nesta revisão.
- Aceite: definir a transição de estado em edição, torná-la transacional e testar
  aumento/redução do alvo, inclusive junto de aportes concorrentes.

### 4. Padronizar limites e precisão das entradas monetárias

- `services/financeiro/receitaService.ts:19,40` e
  `services/metas/metaService.ts:12,23` aceitam números positivos sem limitar
  casas decimais ou o teto de `Decimal(12,2)` do banco.
- Valores fora da capacidade podem chegar ao banco e falhar; frações de centavo
  podem ser arredondadas sem validação explícita da API. O schema de aporte já
  aplica teto e múltiplos de 0,01, mostrando a inconsistência.
- Aceite: estabelecer política comum de centavos/teto para criação e edição,
  retornando erro de validação antes da persistência.

### 5. Tratar consistência do cache entre instâncias

- `lib/cache.ts` usa memória local. O dashboard conserva histórico por 60 segundos
  (`services/dashboard/dashboardService.ts:8,33-37`).
- Uma mutação invalida apenas a instância que a recebeu. Outra instância pode
  mostrar histórico antigo junto de saldo e despesas fixas recém-consultados.
- Limitação já reconhecida em `docs/PERFORMANCE.md`.
- Aceite: remover esse cache ou adotar invalidação compartilhada, com verificação
  de atualização após gravação em outra instância.

### 6. Completar acessibilidade dos modais e testes no navegador

- `components/ui/Modal.tsx` trata Escape e bloqueia rolagem, mas não implementa
  foco inicial, contenção de Tab, restauração de foco ou isolamento do fundo.
- Não foi encontrada suíte Playwright/Cypress/E2E na configuração inspecionada.
- Aceite: testar navegação por teclado e adicionar cenários reais de cadastro,
  login, lançamentos, pagamento/estorno e comportamento responsivo.

### 7. Executar a parte da validação que depende de infraestrutura

- Nesta revisão, 11 testes de integração foram ignorados. Permanecem sem
  validação local os cenários de concorrência, rollback e isolamento no banco.
- Executar a suíte com PostgreSQL local isolado e conferir o pipeline remoto.
- Em homologação, conferir entrega de confirmação/recuperação por e-mail,
  OpenWA real, cron de lembretes, migrações e restauração de backup.
- Estes itens são verificações pendentes, não falhas comprovadas dos serviços.

## P3 — evolução funcional e documentação

### 8. Renovar automaticamente as recorrências

`HORIZONTE_OCORRENCIAS_RECORRENCIA = 12` materializa somente 12 ocorrências.
Não foi encontrado mecanismo de extensão automática. A recorrência semanal,
por exemplo, termina após essas 12 ocorrências. Implementar renovação idempotente
ou comunicar claramente duração e término na interface.

### 9. Completar integrações e modelo de contas

- Open Finance continua sem provedor: `obterProvedorConfigurado()` retorna `null`
  em `services/openfinance/openFinanceService.ts:23-25`.
- O schema não possui contas financeiras, saldo inicial por conta, transferências
  e conciliação bancária; o saldo permanece calculado a partir dos lançamentos.
- Aportes em metas atualizam acumulado/auditoria, sem um registro financeiro
  dedicado de aporte nem integração automática ao caixa. Essa limitação é
  descrita no README e exige uma decisão de produto, não apenas correção técnica.

### 10. Atualizar o roadmap para refletir o código atual

`docs/ROADMAP.md` ainda contém pendências históricas já implementadas: confirmação
de e-mail, limitação compartilhada de autenticação, PostgreSQL no CI, auditoria de
dependências e transações em diversos fluxos financeiros. Também cita ExcelJS,
enquanto o projeto usa `write-excel-file`.

Separar histórico de revisão do backlog ativo e acompanhar pendências com aceite,
responsável e status. Não considerar concluída a implantação apenas porque o
código e os testes existem.

## Limites desta revisão

Não foi feita navegação autenticada, teste de carga, auditoria exaustiva de
segurança ou comprovação dos controles operacionais. Lint/build aprovados e testes
unitários verdes não substituem a validação integrada nem comprovam a saúde da
produção. Esta descrição refere-se ao diagnóstico inicial; consulte a atualização acima para a implementação posterior.

## Compatibilidade do cadastro na publicação

Cadastro mantém entrada automática, sem depender de provedor de e-mail. A confirmação obrigatória exige ativação explícita com `REQUIRE_EMAIL_CONFIRMATION=true` e permanece desativada em produção. Contas bancárias, transferências e conciliação ficam para outra etapa.
