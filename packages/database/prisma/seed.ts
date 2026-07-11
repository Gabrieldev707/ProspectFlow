import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const SEED_CREDITS = 10_000;
const DEMO_EMAIL = "demo@prospectflow.dev";
const DEMO_PASSWORD = "demo12345";

async function main(): Promise<void> {
  const existing = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (existing) {
    console.log(`Seed: demo user already exists (${DEMO_EMAIL}), skipping.`);
    return;
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const user = await prisma.user.create({
    data: {
      name: "Usuário Demo",
      email: DEMO_EMAIL,
      passwordHash
    }
  });

  const organization = await prisma.organization.create({
    data: {
      name: "Agência Demo",
      slug: "agencia-demo",
      ownerId: user.id,
      plan: "FREE",
      credits: SEED_CREDITS,
      members: {
        create: {
          userId: user.id,
          role: "OWNER"
        }
      },
      creditTransactions: {
        create: {
          type: "CREDIT",
          amount: SEED_CREDITS,
          description: "Créditos iniciais de desenvolvimento"
        }
      }
    }
  });

  await prisma.search.create({
    data: {
      organizationId: organization.id,
      createdById: user.id,
      name: "Clínicas odontológicas em Moema",
      country: "Brasil",
      state: "São Paulo",
      city: "São Paulo",
      district: "Moema",
      radiusKm: 10,
      niche: "Clínicas odontológicas",
      keywords: ["dentista", "odontologia", "implante"],
      status: "DRAFT",
      maxResults: 50
    }
  });

  console.log("Seed completed:");
  console.log(`  email:    ${DEMO_EMAIL}`);
  console.log(`  password: ${DEMO_PASSWORD}`);
  console.log(`  credits:  ${SEED_CREDITS}`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
