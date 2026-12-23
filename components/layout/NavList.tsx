"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, NAV_GROUPS } from "@/components/layout/navigation";

function NavigationPending() {
  const { pending } = useLinkStatus();
  return <span role="status" className={`ml-auto h-4 w-4 shrink-0 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin ${pending ? "opacity-100" : "opacity-0"}`}><span className="sr-only">{pending ? "Carregando página" : ""}</span></span>;
}

export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Navegação principal" className="flex flex-col gap-1 px-3">
      {NAV_GROUPS.map(group => <div key={group.label} className="mb-4">
      <p className="px-3 pb-2 pt-3 text-xs font-medium text-[#8fa3ba]">{group.label}</p>
      {group.paths.map(path => NAV_ITEMS.find(item => item.href === path)!).map((item) => {
        const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
        const Icon = item.icon;

        if (!item.disponivel) {
          return (
            <span
              key={item.href}
              aria-disabled="true"
              className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm text-graphite-500"
            >
              <span className="flex items-center gap-3">
                <Icon className="h-5 w-5 shrink-0" />
                {item.label}
              </span>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-graphite-300">
                Em breve
              </span>
            </span>
          );
        }

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              isActive
                ? "border border-[#16405c] bg-[#0b2a3a] text-[#22d3ee]"
                : "border border-transparent text-[#9fb0c3] hover:bg-[#111b29] hover:text-[#e9f0f8]"
            }`}
          >
            <Icon className="h-5 w-5 shrink-0" />
            {item.label}
            <NavigationPending />
          </Link>
        );
      })}
      </div>)}
    </nav>
  );
}
