"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconDashboard, IconDespesas, IconCartoes, IconMenu } from "@/components/ui/icons";
import { QuickActions } from "./QuickActions";

const links = [
  { href: "/dashboard", label: "Início", icon: IconDashboard },
  { href: "/despesas", label: "Despesas", icon: IconDespesas },
  { href: "/cartoes", label: "Cartões", icon: IconCartoes },
];
export function MobileNavigation({ onOpenMenu, menuOpen }: { onOpenMenu: () => void; menuOpen: boolean }) {
  const pathname = usePathname();
  return <nav aria-label="Atalhos do celular" className="mobile-navigation fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-center rounded-t-3xl border-t border-[#1b2a3f] bg-surface/95 shadow-[0_-8px_30px_-18px_#00000066] backdrop-blur-xl px-2 pt-2 lg:hidden">
    {links.slice(0, 2).map(item => <MobileLink key={item.href} item={item} active={pathname === item.href || pathname.startsWith(item.href + "/")} />)}
    <QuickActions compact />
    <MobileLink item={links[2]} active={pathname.startsWith("/cartoes")} />
    <button type="button" onClick={onOpenMenu} aria-expanded={menuOpen} aria-controls="mobile-menu" className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-graphite-500 hover:bg-graphite-50"><IconMenu className="size-5" /><span className="text-[11px] font-medium">Mais</span></button>
  </nav>;
}
function MobileLink({ item, active }: { item: typeof links[number]; active: boolean }) {
  return <Link href={item.href} aria-current={active ? "page" : undefined} className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl ${active ? "bg-[#0b2a3a] text-[#22d3ee]" : "text-graphite-500 hover:bg-graphite-50"}`}><item.icon className="size-5" /><span className="text-[11px] font-medium">{item.label}</span></Link>;
}
