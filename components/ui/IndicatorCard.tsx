import type { ReactNode } from "react";

export type EstadoComponente = "carregando" | "vazio" | "erro" | "sucesso";

type Tom = "neutro" | "sucesso" | "atencao" | "critico";

type IndicatorCardProps = {
  titulo: string;
  icon?: ReactNode;
  destaque?: boolean;
  estado: EstadoComponente;
  valor?: string;
  descricao?: string;
  tom?: Tom;
  mensagemVazio?: string;
  mensagemErro?: string;
};

const corPorTom: Record<Tom, string> = {
  neutro: "text-graphite-900",
  sucesso: "text-aqua-600",
  atencao: "text-[#fbbf24]",
  critico: "text-danger-600",
};

const bordaPorTom: Record<Tom, string> = {
  neutro: "border-[#1b2a3f] bg-[#0d1521]",
  sucesso: "border-[#14532d] bg-[#0a231a]",
  atencao: "border-[#4a3a1a] bg-[#241a0c]",
  critico: "border-[#5a2730] bg-[#2a1215]",
};

/**
 * Card de indicador — componente obrigatório do design system.
 * Trata explicitamente os 4 estados exigidos: carregando, vazio, erro, sucesso.
 */
export function IndicatorCard({
  titulo,
  icon,
  destaque = false,
  estado,
  valor,
  descricao,
  tom = "neutro",
  mensagemVazio = "Sem dados ainda",
  mensagemErro = "Não foi possível carregar",
}: IndicatorCardProps) {
  return (
    <div
      className={`indicator-card relative flex min-w-0 min-h-32 flex-col gap-3 overflow-hidden rounded-3xl border p-4 sm:p-5 ${destaque ? "balance-card" : bordaPorTom[tom]}`}
    >
      <div className="flex items-center justify-between gap-2"><span className={`text-xs font-medium sm:text-sm ${destaque ? "text-[#a8c8e0]" : "text-graphite-600"}`}>{titulo}</span>{icon && <span aria-hidden="true" className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${destaque ? "bg-white/10 text-[#67e8f9]" : "bg-surface/80 text-[#22d3ee]"}`}>{icon}</span>}</div>

      {estado === "carregando" && (
        <div className="flex flex-col gap-2" role="status" aria-label={`Carregando ${titulo}`}>
          <div className="h-8 w-32 animate-pulse rounded bg-graphite-100" />
          <div className="h-3 w-20 animate-pulse rounded bg-graphite-100" />
        </div>
      )}

      {estado === "vazio" && <p className={`py-2 text-sm ${destaque ? "text-[#a8c8e0]" : "text-graphite-500"}`}>{mensagemVazio}</p>}

      {estado === "erro" && (
        <p role="alert" className={`py-2 text-sm ${destaque ? "text-[#fca5a5]" : "text-danger-600"}`}>
          {mensagemErro}
        </p>
      )}

      {estado === "sucesso" && (
        <>
          <span className={`numero-destaque break-words font-semibold ${destaque ? "text-4xl sm:text-5xl text-white tracking-tight" : `text-lg min-[380px]:text-xl sm:text-3xl ${corPorTom[tom]}`}`}>{valor}</span>
          {destaque && tom === "critico" && <span className="w-fit rounded-full bg-[#fca5a5]/15 px-3 py-1 text-xs font-medium text-[#fca5a5]">Saldo negativo</span>}
          {descricao && (destaque ? <details className="relative z-10 mt-1 max-w-xl text-xs leading-relaxed text-[#a8c8e0]"><summary className="w-fit cursor-pointer rounded-lg py-1 underline decoration-white/30 underline-offset-4">Como este saldo é calculado</summary><p className="mt-2">{descricao}</p></details> : <span className="text-xs leading-relaxed text-graphite-500">{descricao}</span>)}
        </>
      )}
    </div>
  );
}
