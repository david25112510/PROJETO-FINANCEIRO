import { createApiHandler } from "@/lib/api-handler";
import { ok } from "@/lib/api-response";
import { getCurrentUserOrApiToken } from "@/lib/session";
import { UnauthorizedError } from "@/lib/errors";
import { dashboardService } from "@/services/dashboard/dashboardService";

export const GET = createApiHandler(async () => {
  const user = await getCurrentUserOrApiToken();
  if (!user) throw new UnauthorizedError();

  const indicadores = await dashboardService.getIndicadores(user.id);
  return ok(indicadores);
});
