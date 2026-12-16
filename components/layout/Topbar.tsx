"use client";

import { usePathname } from "next/navigation";
import { NAV_ITEMS } from "./navigation";
import { QuickActions } from "./QuickActions";
import { IconMenu } from "@/components/ui/icons";
import { UserMenu } from "@/components/layout/UserMenu";
import { PwaInstallButton } from "@/components/pwa/PwaInstallButton";

function mesAtual(): string {
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(new Date());
}

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const pathname = usePathname();
  const current = NAV_ITEMS.find(item => pathname === item.href || pathname.startsWith(item.href + "/"));
  return (
    <header className="relative z-20 flex h-18 shrink-0 items-center gap-3 border-b border-[#1b2a3f] bg-surface/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Abrir menu"
        className="rounded-lg p-2 text-graphite-600 hover:bg-graphite-100 lg:hidden"
      >
        <IconMenu className="h-5 w-5" />
      </button>

      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold text-graphite-900">{current?.label ?? "Minha conta"}</p>
        <p className="truncate text-xs capitalize text-graphite-500">{mesAtual()}</p>
      </div>

      <div className="hidden lg:block"><QuickActions /></div>

      <PwaInstallButton />

      <div>
        <UserMenu />
      </div>
    </header>
  );
}
