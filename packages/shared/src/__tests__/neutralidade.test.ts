import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Anti-objetivo 1 da fase 2: o núcleo não conhece nome de marca. Só os adaptadores (pasta
// `adapters/`, que ainda não existe) e o registro de provedores poderão citar as plataformas.
// Este teste varre o código e as telas de referência e lista cada ocorrência que achar.

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

const MARCAS = /github|gitlab|bitbucket|azure|jira|taiga|atlassian/i;

// Onde procurar: código-fonte, testes de ponta a ponta, o esquema do banco e o design.
const PASTAS = [
  'apps/api/src',
  'apps/api/test',
  'apps/web/src',
  'packages/shared/src',
  'e2e',
  'docs/design',
];
// O README fica de fora de propósito: é o texto público do roadmap e cita as plataformas como
// integrações futuras.
const ARQUIVOS = ['apps/api/prisma/schema.prisma', 'apps/web/index.html'];

const EXTENSOES = new Set(['.ts', '.tsx', '.css', '.html', '.md', '.prisma', '.json', '.svg']);

// Pastas que nunca entram: geradas, dependências e resultados de execução. As migrações antigas
// ficam de fora porque o histórico delas não se reescreve (a migração nova faz a troca).
const IGNORADAS = new Set(['node_modules', 'dist', 'generated', 'test-results']);

// Os adaptadores (só em `apps/api/src`) podem citar as plataformas.
const ADAPTADORES = 'apps/api/src/adapters';

// A landing é texto público, como o README: diz quais plataformas o app conecta (decisão do usuário
// em 2026-12-17). Vale só para ela e o desenho dela.
const LANDING = [
  'apps/web/src/features/landing',
  'docs/design/docs/Especificação — LANDING.md',
  'docs/design/screens/env-landing-D.html',
];

// Este próprio arquivo precisa citar as marcas para procurá-las.
const ESTE_ARQUIVO = relative(RAIZ, fileURLToPath(import.meta.url))
  .split(sep)
  .join('/');

function listar(pasta: string): string[] {
  const achados: string[] = [];
  for (const nome of readdirSync(pasta)) {
    if (IGNORADAS.has(nome)) continue;
    const caminho = join(pasta, nome);
    const relativo = relative(RAIZ, caminho).split(sep).join('/');
    if (relativo === ADAPTADORES || LANDING.includes(relativo)) continue;
    if (statSync(caminho).isDirectory()) {
      achados.push(...listar(caminho));
    } else if (EXTENSOES.has(extname(nome))) {
      achados.push(caminho);
    }
  }
  return achados;
}

function arquivosVarridos(): string[] {
  return [...PASTAS.flatMap((p) => listar(join(RAIZ, p))), ...ARQUIVOS.map((a) => join(RAIZ, a))];
}

function ocorrencias(): string[] {
  const arquivos = arquivosVarridos();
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
  // Garante que o teste não fica verde por varrer pouca coisa.
  it('varre código, testes e designs', () => {
    const lidos = arquivosVarridos().map((a) => relative(RAIZ, a).split(sep).join('/'));
    expect(lidos.length).toBeGreaterThan(200);
    expect(lidos).toContain('apps/api/test/board.int-spec.ts');
    expect(lidos).toContain('docs/design/screens/App-Onb-Tarefas.html');
  });

  it('nenhum nome de marca fora dos adaptadores', () => {
    expect(ocorrencias()).toEqual([]);
  });
});
