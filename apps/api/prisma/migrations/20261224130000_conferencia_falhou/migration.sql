-- O que a última conferência não conseguiu ver (história 28): um pedido à mão feito logo depois,
-- dentro do espaçamento mínimo, repete a falha em vez de dizer que conferiu.
ALTER TABLE "projects"
  ADD COLUMN "release_failed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "tickets_release_failed" BOOLEAN NOT NULL DEFAULT false;
