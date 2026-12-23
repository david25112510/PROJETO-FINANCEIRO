# Roadmap do FinanceOps

Atualizado em 23/12/2026. O diagnóstico anterior está em
[Pendências da revisão](PENDENCIAS-2026-12-23.md), com atualização de status.

## Concluído no código

- Autenticação com confirmação de e-mail, recuperação de senha, sessões e 2FA.
- Limitação de autenticação compartilhada pelo PostgreSQL.
- Transações e testes de concorrência dos fluxos financeiros críticos.
- CI com PostgreSQL, lint, auditoria de dependências, testes e build.
- Correção da cadeia mysql2/Prisma por override compatível.
- Recorrências ancoradas na data original, inclusive em meses curtos.
- Criação/edição de metas recalcula conclusão; edição e aporte usam a mesma trava.
- Validação monetária com centavos e teto de Decimal(12,2) nos cadastros corrigidos.
- Dashboard sem cache de histórico local ao processo.
- Modais nativos com fundo inerte, foco inicial e restauração ao fechar.
- Testes E2E de desktop/celular com banco isolado e transporte de e-mail falso.
- Remoção do módulo WhatsApp, webhooks e lembretes. Histórico preservado.
- Interface informa que recorrências geram 12 ocorrências sem renovação automática.

## Próxima etapa funcional — adiada pelo proprietário

| Item | Critério de conclusão |
| --- | --- |
| Contas, saldo inicial e transferências | Movimentos por conta com migração explícita, isolamento e totais conciliados |
| Conciliação | Comparação com extratos, resolução de divergências e rastreabilidade |
| Histórico financeiro de aportes | Definir relação com caixa e evitar contagem dupla de valores já lançados |
| Open Finance real | Escolher/contratar provedor, definir consentimento e implementar sincronização idempotente |
| Recorrência ilimitada | Renovação idempotente, cancelamento de série e política para registros antigos |

Responsável pela priorização: proprietário. Estado: fora desta entrega, conforme
orientação recebida. Não há integração bancária simulada nem saldo bancário real.

## Implantação e operação

| Item | Responsável | Estado / aceite |
| --- | --- | --- |
| Publicar alterações | Responsável pelo ambiente | Pendente; validar pipeline remoto e deploy |
| Encerrar OpenWA externo | Responsável pelo ambiente | Desativar webhook, gateway/túnel e variáveis antigas após deploy |
| E-mail real | Responsável pelo ambiente | Validar domínio, entrega e links em conta controlada |
| Backups de produção | Responsável pelo banco | Testar restauração em ambiente separado e documentar resultado |
| Monitoramento e retenção | Responsável pela operação | Alertas, responsáveis e retenção definidos |

As verificações locais não comprovam estes controles externos. Consulte
[Publicação](PUBLICACAO.md). As migrações históricas do WhatsApp são mantidas;
não editar migrações já aplicadas nem apagar dados de produção nesta entrega.
