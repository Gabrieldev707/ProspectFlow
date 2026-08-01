/**
 * Preenche o endereço das empresas que já estão no banco sem ele.
 *
 *   pnpm --filter @prospectflow/worker fix:endereco -- --dry-run
 *
 * POR QUE PRECISOU EXISTIR
 *
 * A descoberta nunca persistiu `addressLine`: o provider montava o endereço, o
 * adapter carregava, e o bloco de criação simplesmente não listava o campo.
 *
 * O efeito não é cosmético. `hasFullAddress` alimenta a validação do negócio no
 * scoring, e sem ele o bônus de 25 pontos "negócio validado sem site" nunca
 * dispara. O teto do score cai de ~72 para ~47, toda oportunidade vira MEDIUM,
 * e o filtro "score alto" (>= 75) não encontra nada — o painel promete
 * priorizar e devolve uma lista plana.
 *
 * Medido: 5 de 1.859 empresas tinham endereço, com a Receita tendo logradouro
 * em 100% dos registros.
 *
 * Só toca em empresas vindas da Receita, cruzando por CNPJ (o `externalId`).
 */

import { disconnectPrisma, getPrisma } from "@prospectflow/database";

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const prisma = getPrisma();

  const alvos = await prisma.$queryRaw<
    Array<{ id: string; name: string; logradouro: string | null; numero: string | null }>
  >`
    SELECT c.id, c.name, r.logradouro, r.numero
    FROM companies c
    JOIN receita_estabelecimentos r ON r.cnpj = c."externalId"
    WHERE c."externalProvider" = 'receita'
      AND c."addressLine" IS NULL
      AND r.logradouro IS NOT NULL
      AND r.logradouro <> ''
  `;

  console.log(
    `${alvos.length} empresa(s) sem endereco com dado na Receita${dryRun ? " (DRY RUN)" : ""}\n`
  );

  if (alvos.length === 0) return;

  for (const alvo of alvos.slice(0, 5)) {
    const linha = [alvo.logradouro, alvo.numero].filter(Boolean).join(", ");
    console.log(`  ${alvo.name.slice(0, 34).padEnd(34)} -> ${linha}`);
  }
  if (alvos.length > 5) console.log(`  ... e mais ${alvos.length - 5}`);

  if (dryRun) {
    console.log("\nDRY RUN — nada foi gravado.");
    return;
  }

  // Uma instrucao para tudo: o join ja existe pelo CNPJ e o volume nao justifica
  // ida ao banco por registro.
  const atualizadas = await prisma.$executeRaw`
    UPDATE companies AS c
       SET "addressLine" = NULLIF(
             TRIM(BOTH ', ' FROM CONCAT_WS(', ', NULLIF(r.logradouro,''), NULLIF(r.numero,''))),
             ''
           )
      FROM receita_estabelecimentos AS r
     WHERE r.cnpj = c."externalId"
       AND c."externalProvider" = 'receita'
       AND c."addressLine" IS NULL
       AND r.logradouro IS NOT NULL
       AND r.logradouro <> ''
  `;

  console.log(`
${atualizadas} empresa(s) com endereco preenchido.

O score NAO muda sozinho: rode a pesquisa novamente ou reprocesse o scoring
para que o bonus de negocio validado passe a contar.
`);
}

main()
  .catch((error) => {
    console.error("Falha ao preencher endereco:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());
