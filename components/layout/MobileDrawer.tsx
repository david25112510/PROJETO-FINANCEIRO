"use client";

import { useEffect, useRef } from "react";
import { IconClose } from "@/components/ui/icons";
import { NavList } from "@/components/layout/NavList";

export function MobileDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) onClose(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [onClose]);
  return <dialog ref={dialog} id="mobile-menu" aria-label="Todas as páginas" className="navigation-dialog" onClose={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="flex h-full flex-col bg-[#fcfbfe] text-[#433553]">
      <div className="flex h-18 shrink-0 items-center justify-between border-b border-[#eeeaf3] px-5">
        <span className="text-base font-semibold">Todas as páginas</span>
        <button type="button" onClick={onClose} aria-label="Fechar menu" className="flex size-11 items-center justify-center rounded-xl text-graphite-600 hover:bg-[#eee7f8]"><IconClose className="size-5" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2"><NavList onNavigate={onClose} /></div>
    </div>
  </dialog>;
}
