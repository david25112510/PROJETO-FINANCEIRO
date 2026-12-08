import { pino, stdTimeFunctions } from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: { service: "financeops" },
  redact: { paths: ["password", "senha", "passwordHash", "token", "totpSecret", "codigosBackup", "authorization", "cookie", "*.password", "*.senha", "*.passwordHash", "*.token", "*.totpSecret", "*.codigosBackup", "req.headers.authorization", "req.headers.cookie"], censor: "[redigido]" },
  serializers: { err: (error: unknown) => ({ type: error instanceof Error ? error.name : "Error" }) },
  timestamp: stdTimeFunctions.isoTime,
  transport:
    process.env.NODE_ENV === "development"
      ? { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss" } }
      : undefined,
});

export function childLogger(context: Record<string, unknown>) {
  return logger.child(context);
}
