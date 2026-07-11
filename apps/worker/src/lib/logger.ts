import pino from "pino";
import { loadEnv } from "@prospectflow/config";

const env = loadEnv();

export const logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : "info",
  ...(env.NODE_ENV === "development"
    ? {
        transport: {
          target: "pino-pretty",
          options: { translateTime: "HH:MM:ss", ignore: "pid,hostname" }
        }
      }
    : {})
});
