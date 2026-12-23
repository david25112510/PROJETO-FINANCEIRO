# Revisão de desempenho — 02/12/2026

## Diagnóstico e mudanças

- O endpoint publicado respondia com `x-vercel-id: gru1::iad1`: processamento nos EUA, enquanto o PostgreSQL está em `sa-east-1`. `vercel.json` agora fixa as funções em São Paulo (`gru1`), próximo ao banco. Referência: https://vercel.com/docs/project-configuration/vercel-json#regions.
- Não existia `loading.tsx` nas páginas autenticadas. Adicionado fallback de navegação e indicador de espera nos links, mantendo o menu disponível durante a troca de páginas.
- Dashboard fazia seis agregações mensais além de ler os mesmos lançamentos para o gráfico. Agora reutiliza o histórico, soma em centavos e executa despesas fixas em paralelo. A competência e a chave de cache usam a data brasileira.
- Despesas fixas consultavam saldo somente depois da listagem; agora as duas leituras são paralelas.
- Organização Financeira relia cadastros fixos e calculava o saldo duas vezes. Reutiliza os dados da primeira leitura.
- Cartões executavam duas agregações por cartão. Agora são duas consultas agrupadas para toda a listagem, incluindo os pagamentos antigos em `Fatura.valorPago`.

## Medições

Serviços executados localmente contra o banco, em modo leitura. Médias de duas rodadas com conexão aquecida, sem cache de dashboard; valores indicativos, sujeitos à rede, não representam tempo visual completo da página.

| Serviço | Antes | Depois |
| --- | ---: | ---: |
| Dashboard | 136 ms | 97 ms |
| Despesas fixas | 115 ms | 92 ms |
| Organização Financeira | 119 ms | 93 ms |
| Cartões | 47 ms | 45 ms |

Endpoint público `/api/health` antes do deploy: 1410 ms na primeira chamada, depois 349 e 331 ms. Este endpoint mede acesso ao servidor/banco; não mede páginas autenticadas.

## Validação e limites

Suíte de integração com PostgreSQL local separado, lint e build de produção. Teste de regressão cobre centavos, meses atual/anterior, isolamento entre contas, cartões sem compras, pagamentos históricos e atualização do saldo. A versão atual também verifica o histórico após uma gravação sem invalidação local. Nenhuma transação de teste é criada na conta real.

Em 23/12/2026, o cache em memória do histórico do dashboard foi removido. Cada consulta lê os registros atuais; gravações realizadas por outra instância passam a ser consideradas sem esperar o TTL. As medições acima são históricas, anteriores a essa alteração. O teste de integração cobre uma gravação direta sem invalidação local.

Não foi executado teste de carga nem perfil de CPU em celulares. A paginação de despesas combina fontes no servidor e cresce com a profundidade da página; convém medir antes de migrar para paginação por cursor. Não foi adicionado cache compartilhado de autenticação ou de dados financeiros no navegador.
