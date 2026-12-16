"use client";
import Link from "next/link";
import { IconCartoes, IconDespesas, IconReceitas, IconMetas } from "@/components/ui/icons";
import type { SafeUser } from "@/services/auth/authService";

const shortcuts = [
  { href: "/receitas?novo=1", label: "Nova receita", detail: "Dinheiro que chegou", icon: IconReceitas, color: "bg-[#0a231a] text-[#34d399]" },
  { href: "/despesas?novo=1", label: "Nova despesa", detail: "Gastos do dia a dia", icon: IconDespesas, color: "bg-[#2a1710] text-[#fb923c]" },
  { href: "/despesas-fixas", label: "Contas fixas", detail: "Suas assinaturas e contas", icon: IconMetas, color: "bg-[#2a2108] text-[#fbbf24]" },
  { href: "/cartoes", label: "Meus cartões", detail: "Compras e faturas", icon: IconCartoes, color: "bg-[#0b2a3a] text-[#0891b2]" },
];
export function DashboardHero({ user }: { user: SafeUser }) {
  return <section className="welcome-card relative overflow-hidden rounded-[28px] border border-graphite-200 p-5 sm:p-6">
    <div className="relative z-10">
      <span className="inline-flex rounded-full bg-surface/70 px-3 py-1 text-xs font-medium text-[#22d3ee]">Seu dinheiro, do seu jeito</span>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#e9f0f8] sm:text-3xl">Oi, {user.name.split(" ")[0]} <svg aria-hidden="true" viewBox="0 0 40 40" className="ml-1 inline size-8 text-[#fbbf24]" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="20" cy="20" r="7" fill="#78350f" />{Array.from({ length: 8 }, (_, i) => <path key={i} d="M20 3v5" transform={`rotate(${i * 45} 20 20)`} strokeLinecap="round" />)}</svg></h1>
      <p className="mt-2 max-w-lg text-sm leading-6 text-[#9fb0c3]">Um olhar no seu mês. Mais espaço para os seus planos.</p>
    </div>
    <div className="relative z-10 mt-4 grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">{shortcuts.map(s => <Link key={s.href} href={s.href} className="shortcut-card group flex min-h-16 items-center gap-3 rounded-2xl border border-graphite-200 bg-surface/80 p-3 hover:bg-graphite-50 sm:p-4">
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-2xl ${s.color}`}><s.icon className="size-5" /></span>
      <span className="min-w-0"><span className="block text-xs font-semibold text-[#e9f0f8] sm:text-sm">{s.label}</span><span className="mt-1 hidden text-xs text-graphite-500 sm:block">{s.detail}</span></span>
    </Link>)}</div>
  </section>;
}
