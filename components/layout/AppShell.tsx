"use client";

import { useState, type ReactNode } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { MobileDrawer } from "@/components/layout/MobileDrawer";
import { MobileNavigation } from "@/components/layout/MobileNavigation";

export function AppShell({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <a href="#main-content" className="skip-link">Ir para o conteúdo</a>
      <Sidebar />
      <MobileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMenu={() => setDrawerOpen(true)} />
        <main id="main-content" tabIndex={-1} className="app-content flex-1 overflow-y-auto overscroll-contain px-4 pt-5 sm:px-6 lg:px-8 lg:py-7"><div className="mx-auto w-full max-w-[1440px]">{children}</div></main>
      </div>

      <MobileNavigation onOpenMenu={() => setDrawerOpen(true)} menuOpen={drawerOpen} />
    </div>
  );
}
