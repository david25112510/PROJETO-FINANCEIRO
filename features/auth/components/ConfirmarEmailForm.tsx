"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormField } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";
import type { ApiResponse } from "@/lib/api-response";

export function ConfirmarEmailForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [estado, setEstado] = useState<"inicial" | "confirmado">("inicial");
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function confirmar() {
    setFormError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/v1/auth/confirmar-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const body: ApiResponse<{ message: string }> = await response.json();
      if (!body.sucesso) {
        setFormError(body.erro?.mensagem ?? "Não foi possível confirmar. Solicite um novo link.");
        return;
      }
      setEstado("confirmado");
    } catch {
      setFormError("Falha de conexão. Verifique sua internet e tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  if (estado === "confirmado") {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="rounded-lg bg-aqua-50 px-3.5 py-3 text-sm text-graphite-700">
          E-mail confirmado. Você já pode entrar na sua conta.
        </p>
        <Link href="/login" className="text-center text-sm font-medium text-navy-600 hover:underline">
          Entrar
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {token ? (
        <div className="flex flex-col gap-4">
          {formError && (
            <p role="alert" className="rounded-lg bg-danger-50 px-3.5 py-2.5 text-sm text-danger-600">
              {formError}
            </p>
          )}
          <p className="text-sm text-graphite-500">Clique para confirmar o e-mail da sua conta FinanceOps.</p>
          <Button type="button" loading={loading} onClick={confirmar} className="w-full">
            {loading ? "Confirmando..." : "Confirmar e-mail"}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-graphite-500">
          Informe seu e-mail para receber um novo link de confirmação.
        </p>
      )}
      <ReenviarConfirmacaoForm />
    </div>
  );
}

function ReenviarConfirmacaoForm() {
  const [email, setEmail] = useState("");
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setMensagem(null);
    setFormError(null);
    if (!email.trim()) {
      setFormError("Informe seu e-mail.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/v1/auth/confirmar-email/reenviar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const body: ApiResponse<{ message: string }> = await response.json();
      if (!body.sucesso || !body.dados) {
        setFormError(body.erro?.mensagem ?? "Não foi possível reenviar. Tente novamente.");
        return;
      }
      setMensagem(body.dados.message);
    } catch {
      setFormError("Falha de conexão. Verifique sua internet e tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 border-t border-graphite-100 pt-6">
      <p className="text-sm font-medium text-graphite-700">Não recebeu o link?</p>
      {mensagem && (
        <p role="status" className="rounded-lg bg-aqua-50 px-3.5 py-2.5 text-sm text-graphite-700">
          {mensagem}
        </p>
      )}
      {formError && (
        <p role="alert" className="rounded-lg bg-danger-50 px-3.5 py-2.5 text-sm text-danger-600">
          {formError}
        </p>
      )}
      <FormField label="E-mail" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={loading} />
      <Button type="submit" loading={loading} className="w-full">
        {loading ? "Reenviando..." : "Reenviar link de confirmação"}
      </Button>
    </form>
  );
}
