import { NavList } from "@/components/layout/NavList";

export function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-[#eeeaf3] bg-[#fcfbfe] lg:flex">
      <div className="flex h-20 items-center gap-3 px-6">
        <div className="flex size-11 -rotate-6 items-center justify-center rounded-2xl bg-[#7960b5] text-lg font-bold text-white">f.</div>
        <div><span className="text-lg font-semibold tracking-tight text-[#433553]">FinanceOps</span><p className="text-xs text-[#82788f]">Mais leve. Mais seu.</p></div>
      </div>
      <div className="flex-1 overflow-y-auto py-2">
        <NavList />
      </div>
      <div className="border-t border-[#eeeaf3] px-6 py-4 text-xs text-graphite-500">Seu dinheiro, com mais clareza.</div>
    </aside>
  );
}
