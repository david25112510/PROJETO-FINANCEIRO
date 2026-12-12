"use client";

import { useEffect, useState } from "react";
import {
  criarApiToken,
  listarApiTokens,
  revogarApiToken,
  type ApiTokenDto,
} from "@/features/seguranca/api";
import { formatarData } from "@/lib/format";

export function TokensAgentePainel() {
  const [tokens, setTokens] = useState<ApiTokenDto[]>([]);
  const [estado, setEstado] = useState<"carregando" | "erro" | "sucesso">("carregando");
  const [nome, setNome] = useState("");
  const [criando, setCriando] = useState(false);
  const [tokenNovo, setTokenNovo] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelado = false;

    async function carregar() {
      setEstado("carregando");
      try {
        const resposta = await listarApiTokens();
        if (cancelado) return;
        if (!resposta.sucesso || !resposta.dados) {
          setEstado("erro");
          return;
        }
        setTokens(resposta.dados);
        setEstado("sucesso");
      } catch {
        if (!cancelado) setEstado("erro");
      }
    }

    carregar();
    return () => {
      cancelado = true;
    };
  }, [refreshKey]);

  async function handleCriar() {
    if (nome.trim().length < 2 || criando) return;
    setCriando(true);
    try {
      const resposta = await criarApiToken(nome.trim());
      if (resposta.sucesso && resposta.dados) {
        setTokenNovo(resposta.dados.token);
        setCopiado(false);
        setNome("");
        setRefreshKey((k) => k + 1);
      }
    } finally {
      setCriando(false);
    }
  }

  async function handleCopiar() {
    if (!tokenNovo) return;
    await navigator.clipboard.writeText(tokenNovo);
    setCopiado(true);
  }

  async function handleRevogar(id: string) {
    await revogarApiToken(id);
    setRefreshKey((k) => k + 1);
  }

  return (
    <div className="rounded-xl border border-graphite-200 bg-surface p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-graphite-700">Tokens de acesso (agente)</h2>
      <p className="mt-1 text-xs text-graphite-400">
        Permitem que seu agente lance despesas e receitas por você e consulte dívidas,
        financiamentos, o dashboard, o calendário de vencimentos a simulação de quitação de dívidas e a projeção de fluxo de caixa (posso gastar). O token nunca acessa sua senha ou configurações da conta,
        nem cria, edita ou paga dívidas.
      </p>

      {tokenNovo && (
        <div className="mt-4 rounded-lg border border-warning-500 bg-warning-50 px-4 py-3">
          <p className="text-sm font-medium text-graphite-800">Copie seu token agora</p>
          <p className="mt-1 text-xs text-graphite-500">
            Ele é mostrado uma única vez e não poderá ser exibido de novo. Guarde em local seguro e
            não compartilhe com ninguém além do seu agente.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-graphite-50 px-3 py-2 text-xs text-graphite-800">
              {tokenNovo}
            </code>
            <button
              type="button"
              onClick={handleCopiar}
              className="shrink-0 rounded-lg bg-graphite-900 px-3 py-2 text-sm font-medium text-white hover:bg-graphite-700"
            >
              {copiado ? "Copiado" : "Copiar"}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setTokenNovo(null)}
            className="mt-2 text-xs text-graphite-500 hover:underline"
          >
            Já guardei, ocultar
          </button>
        </div>
      )}

      <div className="mt-4 flex items-center gap-2">
        <input
          type="text"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Nome do token (ex.: Muse)"
          maxLength={60}
          className="min-w-0 flex-1 rounded-lg border border-graphite-200 bg-surface px-3 py-2 text-sm text-graphite-800"
        />
        <button
          type="button"
          onClick={handleCriar}
          disabled={nome.trim().length < 2 || criando}
          className="shrink-0 rounded-lg bg-graphite-900 px-3 py-2 text-sm font-medium text-white hover:bg-graphite-700 disabled:opacity-50"
        >
          {criando ? "Gerando..." : "Gerar token"}
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-2">
        {estado === "carregando" &&
          Array.from({ length: 1 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-lg bg-graphite-50" />
          ))}

        {estado === "erro" && (
          <p role="alert" className="text-sm text-danger-600">
            Não foi possível carregar os tokens.
          </p>
        )}

        {estado === "sucesso" && tokens.length === 0 && (
          <p className="text-sm text-graphite-400">Nenhum token ativo.</p>
        )}

        {estado === "sucesso" &&
          tokens.map((token) => (
            <div
              key={token.id}
              className="flex items-center justify-between rounded-lg bg-graphite-50 px-4 py-3"
            >
              <div>
                <p className="text-sm font-medium text-graphite-800">
                  {token.nome}
                  <span className="ml-2 text-xs font-normal text-graphite-400">{token.prefixo}…</span>
                </p>
                <p className="text-xs text-graphite-400">
                  criado em {formatarData(token.createdAt)}
                  {token.ultimoUsoEm
                    ? ` · último uso em ${formatarData(token.ultimoUsoEm)}`
                    : " · nunca usado"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleRevogar(token.id)}
                className="text-sm text-danger-600 hover:underline"
              >
                Revogar
              </button>
            </div>
          ))}
      </div>
    </div>
  );
}
