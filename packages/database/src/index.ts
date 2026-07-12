import { PrismaClient } from "@prisma/client";

export * from "@prisma/client";
export * from "./credit-service.js";
export * from "./job-records.js";
export * from "./company-external-mapping.js";
export * from "./evidence-engine.js";
export * from "./evidence-normalization.js";
export * from "./hermes-repository.js";

let prismaInstance: PrismaClient | null = null;

/** Lazily instantiated PrismaClient shared by the whole process. */
export function getPrisma(): PrismaClient {
  if (!prismaInstance) {
    prismaInstance = new PrismaClient({
      log:
        process.env.NODE_ENV === "development"
          ? ["warn", "error"]
          : ["error"]
    });
  }
  return prismaInstance;
}

export async function disconnectPrisma(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
  }
}
