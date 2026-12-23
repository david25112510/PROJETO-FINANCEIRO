"use client";

import { useRef } from "react";
import Link from "next/link";
import { IconPlus, IconClose, IconReceitas, IconDespesas, IconCartoes } from "@/components/ui/icons";

const actions = [
  { href: "/receitas?novo=1", label: "Receita", description: "Salário, rendimento ou outra entrada", icon: IconReceitas, tone: "bg-success-50 text-success-600" },
  { href: "/despesas?novo=1", label: "Despesa", description: "Registrar uma saída do seu saldo", icon: IconDespesas, tone: "bg-danger-50 text-danger-600" },
  { href: "/cartoes", label: "Compra no cartão", description: "Escolha o cartão para registrar a compra", icon: IconCartoes, tone: "bg-navy-50 text-navy-600" },
];

export function QuickActions({ compact = false }: { compact?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" onClick={() => dialog.current?.showModal()} aria-label="Novo lançamento" className={compact
      ? "flex min-h-12 flex-col items-center justify-center gap-1 text-[#22d3ee]"
      : "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0891b2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0e7490]"}>
      <span className={compact ? "flex size-10 items-center justify-center rounded-2xl bg-[#0891b2] text-white shadow-sm" : ""}><IconPlus className="size-5" /></span><span className={compact ? "text-[11px] font-semibold" : ""}>{compact ? "Novo" : "Novo lançamento"}</span>
    </button>
    <dialog ref={dialog} aria-labelledby={compact ? "quick-mobile-title" : "quick-title"} className="quick-dialog" onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="bg-surface p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 id={compact ? "quick-mobile-title" : "quick-title"} className="text-xl font-semibold text-graphite-900">O que deseja registrar?</h2>
          <button type="button" aria-label="Fechar ações rápidas" onClick={() => dialog.current?.close()} className="flex size-11 shrink-0 items-center justify-center rounded-xl text-graphite-500 hover:bg-graphite-100"><IconClose className="size-5" /></button>
        </div>
        <p className="mb-5 text-sm text-graphite-500">Escolha o tipo de lançamento para continuar.</p>
        <div className="space-y-3">{actions.map(action => <Link key={action.href} href={action.href} onClick={() => dialog.current?.close()} className="flex items-center gap-4 rounded-2xl border border-graphite-200 p-4 hover:border-aqua-500 hover:bg-aqua-50">
          <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${action.tone}`}><action.icon className="size-5" /></span>
          <span><span className="block font-semibold text-graphite-900">{action.label}</span><span className="mt-1 block text-sm text-graphite-500">{action.description}</span></span>
        </Link>)}</div>
      </div>
    </dialog>
  </>;
}
