"use client";

import { useAuth } from "@/components/providers/AuthProvider";
import { AlertaVencimentos } from "@/features/dashboard/components/AlertaVencimentos";
import { DashboardHero } from "@/features/dashboard/components/DashboardHero";
import { PossoGastarResumo } from "@/features/dashboard/components/PossoGastarResumo";
import { IndicadoresGrid } from "@/features/dashboard/components/IndicadoresGrid";
import { UltimosLancamentosLazy } from "@/features/dashboard/components/UltimosLancamentosLazy";

export default function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="flex flex-col gap-6">
      <DashboardHero user={user} />
      <AlertaVencimentos />
      <PossoGastarResumo />
      <IndicadoresGrid />
      <UltimosLancamentosLazy />
    </div>
  );
}
