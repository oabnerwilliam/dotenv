// As variáveis da abertura de equipes (`OPEN_TEAMS` e `TEAM_CREATION_LIMIT`, fase 4) chegam à API
// em produção só pelo nome, como as demais opcionais: ausentes no `.env`, valem os padrões da API
// (criação aberta desligada, limite de 3 equipes por conta). O compose lista as variáveis da API
// uma a uma, então elas precisam estar na lista para o operador poder ligá-las.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const COMPOSE = readFileSync(new URL('../compose.yml', import.meta.url), 'utf8');

test('o compose de produção repassa OPEN_TEAMS e TEAM_CREATION_LIMIT à API, sem valor fixo', () => {
  assert.ok(
    COMPOSE.includes('OWNER_EMAIL'),
    'o arquivo certo foi lido (lista as variáveis da API)',
  );
  // Só o nome, sem `=` nem valor: ausente no `.env`, a variável nem chega à API, e valem os
  // padrões (criação aberta desligada). Um `true` fixo no arquivo abriria a criação sem o operador pedir.
  assert.match(COMPOSE, /^ {6}OPEN_TEAMS:\s*$/m);
  assert.match(COMPOSE, /^ {6}TEAM_CREATION_LIMIT:\s*$/m);
});
