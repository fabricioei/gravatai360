import pino from "pino";

/** Logs estruturados (JSON). Nunca registrar segredos ou dados pessoais. */
export const logger = pino({
  name: "g360-worker",
  level: process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: ["*.password", "*.token", "*.secret", "*.authorization", "*.cookie"],
    censor: "[omitido]",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});
