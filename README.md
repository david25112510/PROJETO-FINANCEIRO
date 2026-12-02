# FinanceOps

Aplicação web de gestão financeira pessoal com receitas, despesas, cartões,
faturas, dívidas, financiamentos, metas, relatórios, importação de extratos e
indicadores de saúde financeira.

## Recursos atuais

- cadastro público de contas, recuperação de senha por e-mail e autenticação com sessões, bloqueio por tentativas e 2FA por TOTP;
- receitas e despesas simples, recorrentes ou parceladas;
- cartões, compras parceladas, ciclos de fatura e pagamentos;
- dívidas com atualização de saldo, histórico de evolução, simulação de quitação e financiamentos Price/SAC;
- gráfico interativo de saúde financeira com receitas, despesas e margem mensal dos últimos seis meses, além da redução dos saldos de dívidas;
- metas financeiras e sugestão de aporte;
- relatórios por período com exportação em PDF e Excel;
- importação de arquivos OFX e CSV com detecção de duplicidade;
- PWA responsivo com shell público para indisponibilidade de rede;
- WhatsApp via gateway OpenWA externo, com vínculo de telefone, comandos e proteção contra lançamentos duplicados;
- base preparada para Open Finance, ainda sem provedor bancário real.

## Tecnologias

Next.js 16, React 19, TypeScript, PostgreSQL, Prisma, Tailwind CSS e Zod.

## Acompanhamento de dívidas e saúde financeira

Em **Dívidas → Atualizar saldo**, informe o valor devido ao credor e, se desejar,
o motivo. O histórico mostra os dez registros mais recentes; as mudanças mais
antigas continuam armazenadas. Saldo zero marca a dívida como quitada; um novo
saldo positivo reabre a dívida. Atualizações e pagamentos são serializados por
dívida e gravados junto do histórico e da auditoria. Uma atualização baseada
em saldo desatualizado é recusada para evitar sobrescrever outra alteração.

A redução é `(valor original − saldo atual) / valor original × 100`. Ela não
significa necessariamente valor pago: também pode resultar de descontos. Juros
que elevem o saldo acima do original são apresentados como aumento.
Atualizar ou quitar uma dívida não cria automaticamente uma despesa.

No dashboard, selecione um mês nas barras para consultar receitas, despesas
(incluindo compras de cartão), saldo e margem. A margem é
`(receitas − despesas) / receitas × 100`; sem receita ela não é calculada.
Meses vazios não recebem uma avaliação positiva. Os dados são os lançamentos
cadastrados, inclusive futuros dentro do mês, não uma classificação de crédito
nem uma análise de patrimônio, reserva ou financiamentos.

A migração `20261130120000_historico_dividas` preserva as dívidas existentes e
registra seu saldo atual como ponto inicial, sem inventar pagamentos passados.

## Gastos, cartão e saldo disponível

Clique em qualquer área do cartão na lista **Cartões** para abrir seu dashboard
exclusivo. O painel reúne limite total, utilizado e disponível, parcelas restantes,
próxima fatura e gráfico dos compromissos futuros. Use **Editar limite e dados**
para alterar nome, bandeira, cor, limite, datas e ativação; **Lançar gasto** para
compras novas ou antigas; e as seções **Compras e parcelas** e **Faturas e pagamentos**
para gerenciar o histórico. Após salvar, os indicadores e listas do cartão são
recarregados e o dashboard geral usa os mesmos registros financeiros.
Mudanças nas datas do cartão atualizam faturas futuras sem pagamentos, mantendo
seus meses de referência; faturas anteriores e pagamentos são preservados.

Em **Despesas → Novo lançamento**, escolha Pix, débito, dinheiro ou crédito.
No crédito, selecione o cartão, informe o valor total e se a compra é parcelada.
O sistema distribui os centavos e cria faturas mensais consecutivas, atualizando
o limite usado pelo total ainda devido. Compras aparecem também na lista de despesas.

Em **Cartões → abrir cartão → Cadastrar compra**, escolha **Compra já realizada**.
Informe o valor total original, a data da compra, o número total de parcelas,
quantas já foram pagas antes do cadastro e o mês de fechamento da próxima fatura.
Exemplo: R$ 1.200 em 12 parcelas, com 5 pagas, ocupa R$ 700 do limite e gera as
parcelas 6/12 até 12/12. O histórico anterior não gera débitos novos no caixa.
Compras totalmente quitadas podem ser registradas com todas as parcelas pagas:
preservam o valor original e geram um registro de referência com valor a cobrar zero.

A tabela **Todas as compras do cartão** mostra valor original, parcelas totais e
restantes, com **Editar compra** para corrigir os dados e recalcular toda a série
em uma única operação. Quando uma fatura da série já possui pagamento registrado,
somente descrição, categoria e observações podem ser corrigidas; os valores pagos
são preservados. Uma parcela é considerada quitada quando toda a sua fatura foi paga;
pagamentos parciais liberam limite, mas não são atribuídos arbitrariamente a uma compra.
Os cadastros antigos não têm seu histórico original inventado pela migração.

Em **Pagar fatura**, registre pagamento integral ou parcial, inclusive antecipado.
O valor diminui o **Saldo atual disponível**, libera limite e fica no histórico.
Também aparece na lista de despesas como **Pagamento de cartão — nome do cartão**,
identificado como saída de caixa. As receitas originais permanecem intactas.
Esse lançamento usa o registro de pagamento existente, sem criar uma segunda despesa.
O registro não realiza pagamento bancário. Reenvios com a mesma chave de pagamento
são processados uma só vez. Compras de faturas com pagamentos não podem ser excluídas;
cartões com pagamentos devem ser desativados para preservar o histórico financeiro.

O saldo disponível soma receitas até hoje, subtrai despesas diretas até hoje e
todos os pagamentos de fatura (incluindo os totais de pagamentos antigos).
É um saldo calculado pelos lançamentos, não uma consulta ao banco.
Compras no crédito entram nas despesas e no gráfico mensal, mas só saem do caixa
ao pagar a fatura. O pagamento não é somado novamente às despesas do mês.
Lançamentos antigos permanecem com forma de pagamento “Não informado”; a migração
não converte despesas antigas em compras nem inventa datas para pagamentos antigos.

## Despesas fixas mensais

O menu **Despesas fixas** permite cadastrar uma previsão mensal por categoria,
com valor, vencimento, mês inicial e observações. Vencimentos em dias que não
existem no mês são ajustados ao último dia. Use os filtros de mês, categoria,
situação e nome; sugestões de contas preenchem o formulário sem criar registros.

O dashboard mostra **Gasto fixo previsto**, valor pago e previsão ainda pendente.
Uma previsão não cria despesas nem reduz caixa. **Pagar despesa** cria uma única
saída na data e categoria informadas, reduzindo o saldo e alimentando os relatórios
e o gráfico principal. O valor pago pode diferir da estimativa. Pagamentos para
um mês futuro podem ser antecipados, mas sua data não pode ser futura.
O botão registra um pagamento feito fora do sistema; não faz transferência bancária.

A combinação despesa/mês é única, com bloqueio transacional para impedir dois
débitos simultâneos. Editar previsões preserva valores e vencimentos já pagos.
Pausar remove previsões não pagas; o histórico permanece visível. **Estornar
pagamento** reverte o lançamento e restaura o saldo, com auditoria. Pagamentos
vinculados não podem ser alterados/excluídos pela tela genérica de despesas.
Contas já lançadas manualmente não são conciliadas automaticamente: evite pagá-las
novamente neste módulo. Previsões de meses anteriores ainda não pagas seguem os
dados atuais do cadastro; os pagamentos mantêm suas informações históricas.

O gráfico de saúde financeira usa linhas e áreas com escala explícita em reais,
seleção de mês por toque/teclado e resumo dos valores exatos. Mostra lançamentos
registrados, incluindo compras no crédito; previsões fixas não pagas são exibidas
separadamente para não inflar as despesas realizadas.

## Instalação local

1. Copie `.env.example` para `.env` e ajuste os valores.
2. Instale as dependências com `npm install`.
3. Aplique as migrações com `npm run db:deploy`.
4. Opcionalmente, defina as variáveis `SEED_ADMIN_*` e crie um usuário inicial com `npm run db:seed`; também é possível criar uma conta pela tela `/criar-conta`.
5. Inicie o projeto com `npm run dev` e acesse `http://localhost:3000`.

Não use as credenciais de exemplo em ambientes publicados.

Depois de atualizar o código com `git pull`, execute `npm ci` se o lockfile
mudou. Se o schema Prisma mudou, regenere o cliente com `npx prisma generate`
e aplique as migrações no banco local com `npm run db:deploy` antes de iniciar
o aplicativo. Um cliente antigo pode causar erros de TypeScript mesmo com o
código sincronizado com o GitHub.

## Verificações

```bash
npm run lint
npm test
npm run build
```

## Arquitetura

- `app/`: páginas e rotas HTTP;
- `features/`: interfaces e comunicação dos módulos no navegador;
- `services/`: regras de negócio;
- `repositories/`: acesso ao banco;
- `prisma/`: esquema e migrações;
- `tests/`: testes automatizados das regras críticas.

O plano de evolução e os riscos conhecidos estão em `docs/ROADMAP.md`.
O passo a passo para publicar o sistema está em `docs/PUBLICACAO.md`.
O mesmo guia inclui a instalação do OpenWA e os arquivos de `deploy/openwa/`.

## Produção

- aplicação: Vercel — `https://projeto-financeiro-amber.vercel.app`;
- banco: PostgreSQL no Neon;
- código e CI: GitHub, branch `master`;
- verificação de disponibilidade: `GET /api/health`.

Os valores de conexão e autenticação são configurados somente nos ambientes
protegidos. O repositório contém apenas os nomes das variáveis necessárias.
# Planejamento de despesas fixas

Em **Despesas fixas → Editar**, configure o percentual anual (0 desativa), o primeiro mês de reajuste e os lembretes pelo WhatsApp. O valor cadastrado é a base anterior ao primeiro reajuste; o percentual é aplicado nesse mês e a cada 12 meses, de forma composta, arredondando centavos a cada aniversário. Não há busca automática de IPCA/IGP-M. Os pagamentos preservam seu valor previsto histórico.

A previsão mostra o mês atual e os 11 seguintes, com total, valores previstos, pagos e pendentes. Inclui reajustes e exclui despesas pausadas/não iniciadas, preservando pagamentos já feitos. Não projeta receitas, cartões ou despesas variáveis e não altera o caixa.

O cron `/api/cron/despesas-fixas` executa diariamente às 12h UTC (9h de Brasília, com variação de até uma hora no plano Hobby). Configure `CRON_SECRET` como segredo aleatório de produção antes de publicar. O endpoint recusa chamadas sem o Bearer correto. Referências: [autenticação e concorrência](https://vercel.com/docs/cron-jobs/manage-cron-jobs), [limites do agendamento](https://vercel.com/docs/cron-jobs/usage-and-pricing).

Lembretes são opt-in por despesa, de 0 a 7 dias antes do vencimento, somente para telefone ativo/verificado. A janela inclui o dia do vencimento, permitindo agendamento posterior ao cadastro e atravessando viradas de mês. Pagas, pausadas e ainda não iniciadas são ignoradas. Cada despesa/competência possui uma reserva única persistente, compartilhando a trava de edição/pagamento. Após reservar, há uma única tentativa: resposta bem-sucedida marca `ENVIADO`; erro/timeout marca `NAO_CONFIRMADO`; interrupção pode deixar `EM_ENVIO`. Nos dois últimos casos a interface informa envio sem confirmação e **não há repetição automática**, pois o gateway pode ter aceitado a mensagem antes de falhar a resposta. `ENVIADO` significa aceito pelo gateway, não confirmação de leitura no celular. Uma pequena corrida com um pagamento posterior à reserva é tratada no texto do lembrete (“se acabou de pagar, desconsidere”).

Com OpenWA local, computador, Docker, sessão WhatsApp, gateway e túnel precisam continuar funcionando. Túnel temporário pode mudar de URL ao reiniciar; atualize `OPENWA_BASE_URL` e publique novamente. Cada execução tem orçamento de 40 segundos antes de iniciar outra tentativa (timeout de envio: 8 segundos; função: 60 segundos). Execuções incompletas retornam `incompleto: true`; monitore os logs caso a quantidade de contas cresça. Os testes usam transporte falso e PostgreSQL local, sem enviar mensagens reais.

## Pagamento de parcelas de financiamento

Em Financiamentos → Parcelas e pagamentos → Pagar parcela, escolha o número da parcela pendente, o valor integral pago, a data e a forma (Pix, débito ou dinheiro). O valor sugerido vem da tabela Price/SAC; pode ser ajustado ao boleto, sem recalcular o contrato. O pagamento cria uma Despesa vinculada na mesma transação, reduz o saldo disponível e o resultado do mês da data informada. Não há transferência bancária nem pagamento parcial. Não registre novamente uma parcela já lançada manualmente em Despesas.

O histórico mostra parcelas pagas, total registrado e progresso. A última parcela registrada quita o financiamento automaticamente. Estornar remove a saída, devolve o valor ao saldo e reabre a parcela/financiamento. Pagamentos de outra conta, datas futuras/anteriores à contratação e parcelas inexistentes são recusados. A chave única por financiamento/parcela e a trava de linha evitam duplicidade em cliques simultâneos. Pagamentos vinculados são corrigidos apenas pelo estorno, e financiamentos com pagamentos não podem ser excluídos. Financiamentos quitados antes deste recurso permanecem sem movimentação retroativa.

## Contratos e carnês conferidos

Financiamentos podem receber cronograma contratual e histórico anterior por importação administrativa (`importarContratoFinanciamento`). A importação exige titular, versão esperada do cadastro e cronograma completo das parcelas restantes. Os dados pessoais e documentos de produção ficam fora do repositório.

O valor e os vencimentos do carnê prevalecem sobre a simulação Price/SAC. A tela exibe as condições contratuais, composição financiada, CET, parcelas pagas/pendentes e soma nominal restante. Não inventa juros/amortização por parcela ou saldo de quitação quando o documento não fornece esses valores. O cronograma usa valores nominais; encargos/descontos devem ser conferidos no boleto atualizado.

`parcelasPagasAntes` representa as primeiras N parcelas já pagas, sem criar saídas retroativas nem inventar datas de pagamento. Pagamentos já registrados são preservados: o progresso conta a união do histórico e dos pagamentos posteriores, sem duplicar parcelas. Novos pagamentos dentro do histórico são bloqueados. O estorno de uma saída já existente nessa faixa devolve o valor ao caixa, mas mantém o histórico informado. A quitação automática considera ambos. O cadastro guarda as referências dos documentos e a diferença entre datas originais e atuais.

## Organização financeira — método 50-30-20

Rota `/organizacao-financeira`, API autenticada `/api/v1/organizacao-financeira` (GET por mês, PATCH de classificação). Divide as receitas cadastradas do mês, com data até hoje em Brasília, em 50% necessidades, 30% desejos e 20% prioridades. Receitas futuras são informadas separadamente e não liberam orçamento. O último grupo absorve os centavos restantes. Os valores cadastrados devem ser líquidos.

Exibe realizado, previsto, comprometido e restante por grupo, além de itens sem classificação e sugestões a revisar. Compras do cartão entram por parcela/data; pagamento de fatura não duplica o gasto. Fixas pendentes e parcelas contratuais de financiamento entram como previsão no mês do vencimento, sem encargos estimados. Pagamentos reais entram na data do lançamento. Financiamentos sem carnê não geram previsão; a tela informa a limitação. Atrasos de outros meses não são transportados automaticamente. Saldos acumulados de Metas e Dívidas não são aportes mensais e não entram como gasto: registrar a destinação mensal uma vez em Despesas e classificá-la como prioridade.

Classificações de categorias ou itens são persistentes e isoladas por titular; não alteram valores nem saldo. Sugestões pelo nome da categoria ficam identificadas. Itens desconhecidos permanecem sem classificação, com aviso de orçamento incompleto. Necessidades e desejos têm limites de referência; os 20% são meta de destinação. Não existe teto individual automático para cada subcategoria: elas compartilham o limite do grupo. Referência: [Serasa — método 50-30-20](https://www.serasa.com.br/score/blog/metodo-50-30-20-como-utilizar/).

## Encargos de parcelas atrasadas

O cadastro contratual pode conter `encargosAtraso` com multa fixa, taxa por 30 dias e fonte. O modal consulta uma prévia autenticada ao trocar parcela/data, exibe principal, atraso, multa, juros e total, e atualiza o saldo após pagar. Para essa estimativa, juros = principal × taxa/100 × dias corridos/30, arredondados no final; a multa ocorre uma vez e apenas após o vencimento. Não soma novamente a taxa normal do financiamento. Sem regra ou vencimento, mantém valor manual; não presume taxas de outro contrato. É possível usar o valor do boleto atualizado manualmente. A estimativa não garante o valor de cobrança bancária, que pode considerar critérios adicionais.

No modo automático o servidor recalcula dentro da transação de pagamento e rejeita total desatualizado. O cálculo e a opção automático/manual ficam na auditoria; o valor final gera a saída de caixa. Alterar a prévia ou cadastrar regras não registra pagamento. Datas inválidas/futuras, parcela de outro titular, pagamentos repetidos e histórico anterior continuam protegidos.
