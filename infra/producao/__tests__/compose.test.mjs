// A chave de abertura de equipes (`OPEN_TEAMS`) fica de fora da produção até a história 01c da fase 4
// (aceite de convite por consentimento). A API já se recusa a subir com ela ligada em produção; aqui
// se confere a outra trava: o compose lista as variáveis da API uma a uma e não pode repassá-la.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const COMPOSE = readFileSync(new URL('../compose.yml', import.meta.url), 'utf8');

test('o compose de produção não repassa OPEN_TEAMS à API', () => {
  assert.ok(
    COMPOSE.includes('OWNER_EMAIL'),
    'o arquivo certo foi lido (lista as variáveis da API)',
  );
  assert.doesNotMatch(COMPOSE, /OPEN_TEAMS/);
});
