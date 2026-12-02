import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Anti-objetivo 1 da fase 2: o núcleo não conhece nome de marca. Só os adaptadores (pasta
// `adapters/`, que ainda não existe) e o registro de provedores poderão citar as plataformas.
// Este teste varre o código e as telas de referência e lista cada ocorrência que achar.

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

const MARCAS = /github|gitlab|bitbucket|azure|jira|taiga/i;

// Onde procurar: código-fonte, testes de ponta a ponta, o esquema do banco e o design.
const PASTAS = ['apps/api/src', 'apps/web/src', 'packages/shared/src', 'e2e', 'docs/design'];
const ARQUIVOS = ['apps/api/prisma/schema.prisma'];

const EXTENSOES = new Set(['.ts', '.tsx', '.css', '.html', '.md', '.prisma', '.json']);

// Pastas que nunca entram: geradas, dependências e resultados de execução. As migrações antigas
// ficam de fora porque o histórico delas não se reescreve (a migração nova faz a troca).
const IGNORADAS = new Set(['node_modules', 'dist', 'generated', 'test-results', 'adapters']);

// Este próprio arquivo precisa citar as marcas para procurá-las.
const ESTE_ARQUIVO = relative(RAIZ, fileURLToPath(import.meta.url)).split(sep).join('/');

function listar(pasta: string): string[] {
  const achados: string[] = [];
  for (const nome of readdirSync(pasta)) {
    if (IGNORADAS.has(nome)) continue;
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) {
      achados.push(...listar(caminho));
    } else if (EXTENSOES.has(nome.slice(nome.lastIndexOf('.')))) {
      achados.push(caminho);
    }
  }
  return achados;
}

function ocorrencias(): string[] {
  const arquivos = [...PASTAS.flatMap((p) => listar(join(RAIZ, p))), ...ARQUIVOS.map((a) => join(RAIZ, a))];
  const achados: string[] = [];
  for (const arquivo of arquivos) {
    const caminho = relative(RAIZ, arquivo).split(sep).join('/');
    if (caminho === ESTE_ARQUIVO) continue;
    readFileSync(arquivo, 'utf8')
      .split(/\r?\n/)
      .forEach((linha, i) => {
        if (MARCAS.test(linha)) achados.push(`${caminho}:${i + 1}: ${linha.trim().slice(0, 100)}`);
      });
  }
  return achados;
}

describe('neutralidade de ferramentas', () => {
  it('nenhum nome de marca fora dos adaptadores', () => {
    expect(ocorrencias()).toEqual([]);
  });
});
