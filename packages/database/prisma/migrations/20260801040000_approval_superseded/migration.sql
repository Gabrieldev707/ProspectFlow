-- Uma reanálise do Hermes sobre a MESMA empresa criava uma nova aprovação sem
-- encerrar a anterior. A fila chegou a 27 pendências para 14 empresas: a BEBUS
-- BAR aparecia três vezes, uma por e-mail e duas por WhatsApp. O risco não é
-- cosmético — o operador aborda a mesma empresa duas vezes, por dois canais,
-- com dois argumentos diferentes.
--
-- SUPERSEDED existe porque nenhum status atual diz a verdade sobre esse caso:
-- REJECTED afirmaria que o operador recusou, EXPIRED que o prazo venceu.
-- Nenhuma pessoa decidiu nada aqui.
ALTER TYPE "ApprovalStatus" ADD VALUE IF NOT EXISTS 'SUPERSEDED';
