-- Receita Federal — Dados Abertos do CNPJ.
--
-- Tabela de REFERÊNCIA (fonte de descoberta), não entidade de negócio: não
-- pertence a uma organização. É o censo oficial de empresas brasileiras.
--
-- Carregada com recorte: Brasil inteiro, apenas os CNAEs prospectáveis.

CREATE TABLE "receita_estabelecimentos" (
    "cnpj" VARCHAR(14) NOT NULL,
    "cnpjBasico" VARCHAR(8) NOT NULL,
    "razaoSocial" TEXT NOT NULL,
    "nomeFantasia" TEXT,
    "normalizedName" TEXT NOT NULL,
    "cnaePrincipal" VARCHAR(7) NOT NULL,
    "situacaoCadastral" VARCHAR(2) NOT NULL,
    "dataSituacao" TIMESTAMP(3),
    "logradouro" TEXT,
    "numero" TEXT,
    "complemento" TEXT,
    "bairro" TEXT,
    "municipio" TEXT NOT NULL,
    "municipioCodigo" VARCHAR(7),
    "uf" VARCHAR(2) NOT NULL,
    "cep" VARCHAR(8),
    "telefone1" TEXT,
    "telefone2" TEXT,
    "email" TEXT,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "receita_estabelecimentos_pkey" PRIMARY KEY ("cnpj")
);

-- Consulta principal do Radar: cidade + segmento.
CREATE INDEX "receita_estabelecimentos_uf_municipio_cnaePrincipal_idx"
    ON "receita_estabelecimentos"("uf", "municipio", "cnaePrincipal");

CREATE INDEX "receita_estabelecimentos_cnaePrincipal_idx"
    ON "receita_estabelecimentos"("cnaePrincipal");

-- Match reverso contra empresas já descobertas por outros providers.
CREATE INDEX "receita_estabelecimentos_normalizedName_municipio_idx"
    ON "receita_estabelecimentos"("normalizedName", "municipio");
