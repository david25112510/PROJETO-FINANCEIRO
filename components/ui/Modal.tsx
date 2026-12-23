"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconClose } from "@/components/ui/icons";

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
};

const larguraPorTamanho = {
  sm: "sm:max-w-md",
  md: "sm:max-w-xl",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-4xl",
};

/**
 * Modal de ação rápida — componente obrigatório do design system.
 * Usado para criação/edição rápida de lançamentos.
 */
export function Modal({ open, onClose, title, children, footer, size = "md" }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    // Native modal dialogs make the background inert and contain keyboard focus.
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-modal-panel] button")?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <dialog ref={dialogRef} aria-labelledby={titleId}
      tabIndex={-1}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const dialog = event.currentTarget;
        const items = Array.from(dialog.querySelectorAll<HTMLElement>(
          'button, a[href], input, select, textarea, [tabindex]',
        )).filter(item => item.tabIndex >= 0 && !item.matches(":disabled") && item.getClientRects().length > 0);
        const first = items[0], last = items.at(-1);
        if (!first) { event.preventDefault(); dialog.focus(); return; }
        const current = document.activeElement;
        if (event.shiftKey && (current === first || !items.includes(current as HTMLElement))) {
          event.preventDefault(); last?.focus();
        } else if (!event.shiftKey && (current === last || !items.includes(current as HTMLElement))) {
          event.preventDefault(); first.focus();
        }
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-transparent p-0 text-graphite-900 backdrop:bg-transparent">
    <div className="flex h-full items-end justify-center sm:items-center sm:p-5">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Fechar modal"
        onClick={onClose}
        className="absolute inset-0 bg-graphite-900/65 backdrop-blur-sm"
      />
      <div
        data-modal-panel
        className={`relative flex max-h-[calc(100dvh-0.75rem)] w-full flex-col overflow-hidden rounded-t-3xl border border-white/80 bg-white/95 shadow-[0_35px_100px_-25px_rgba(7,16,29,.75),0_0_0_1px_rgba(21,154,156,.08)] backdrop-blur-xl sm:max-h-[calc(100dvh-2.5rem)] sm:rounded-3xl ${larguraPorTamanho[size]}`}
      >
        <div className="relative flex shrink-0 items-center justify-between overflow-hidden border-b border-graphite-100 bg-[linear-gradient(120deg,#fbfcfe,#f2f7fb)] px-4 py-3.5 sm:px-6 sm:py-4">
          <span className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-aqua-500 to-navy-500" />
          <h2 id={titleId} className="text-base font-semibold text-graphite-900">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-md p-1.5 text-graphite-400 hover:bg-graphite-100 hover:text-graphite-700"
          >
            <IconClose className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">{children}</div>

        {footer && (
          <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-graphite-100 bg-panel px-4 py-3 sm:px-6 sm:py-4">
            {footer}
          </div>
        )}
      </div>
    </div>
    </dialog>,
    document.body,
  );
}
