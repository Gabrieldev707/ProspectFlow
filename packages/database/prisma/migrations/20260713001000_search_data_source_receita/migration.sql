-- Procedência do dado: o censo da Receita Federal é uma fonte de primeira
-- classe, distinta de "IMPORTED" (que é carga manual do usuário).
--
-- Em migration separada porque ALTER TYPE ... ADD VALUE tem restrições de
-- transação no PostgreSQL e não deve dividir arquivo com DDL de tabela.
ALTER TYPE "SearchDataSource" ADD VALUE IF NOT EXISTS 'RECEITA_FEDERAL';
