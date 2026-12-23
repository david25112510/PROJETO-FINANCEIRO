import { NavList } from "@/components/layout/NavList";

export function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-[#1b2a3f] bg-[#0a111c] lg:flex">
      <div className="flex h-20 items-center gap-3 px-6">
        <div className="flex size-11 -rotate-6 items-center justify-center rounded-2xl bg-[#06b6d4] text-lg font-bold text-white">f.</div>
        <div><span className="text-lg font-semibold tracking-tight text-[#e9f0f8]">FinanceOps</span><p className="text-xs text-[#8fa3ba]">Mais leve. Mais seu.</p></div>
      </div>
      <div className="flex-1 overflow-y-auto py-2">
        <NavList />
      </div>
      <div className="border-t border-[#1b2a3f] px-6 py-4 text-xs text-graphite-500">Seu dinheiro, com mais clareza.</div>
    </aside>
  );
}
