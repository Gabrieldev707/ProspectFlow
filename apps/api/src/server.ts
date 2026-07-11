import { loadEnv } from "@prospectflow/config";
import { disconnectPrisma } from "@prospectflow/database";
import { buildApp } from "./app.js";
import { closeQueues } from "./queues/index.js";

async function main(): Promise<void> {
  const env = loadEnv();
  const app = await buildApp(env);

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info(`${signal} received, shutting down`);
    await app.close();
    await closeQueues();
    await disconnectPrisma();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  try {
    await app.listen({ port: env.API_PORT, host: "0.0.0.0" });
    app.log.info(`API docs available at http://localhost:${env.API_PORT}/docs`);
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

void main();
