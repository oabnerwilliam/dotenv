import { beforeEach, describe, expect, it } from 'vitest';
import {
  announceSignOut,
  clearReturnPath,
  followSignOut,
  forgetReturnPath,
  readReturnPath,
  resumeReturnPath,
  safeReturnPath,
  saveReturnPath,
} from '../returnPath';

describe('safeReturnPath', () => {
  it.each(['/p/atlas?x=1', '/', '/onboarding/equipe', '/p/atlas#topo', '/p/login'])(
    'aceita o caminho interno %s',
    (path) => {
      expect(safeReturnPath(path)).toBe(path);
    },
  );

  it.each([
    '//site',
    '/\\site',
    'https://site',
    'javascript:alert(1)',
    'p/atlas',
    '',
    null,
    undefined,
    // O navegador apaga tabulações e quebras de linha: isto viraria "//site".
    '/\t/site',
    '/\n/site',
    // Os pontos se resolvem para "//site".
    '/..//site',
    '/%2e%2e//site',
    // Voltar para as telas de login prenderia a pessoa nelas.
    '/login',
    '/login/',
    '/login?x=1',
    '/auth/callback?code=abc',
  ])('troca %j por /', (value) => {
    expect(safeReturnPath(value)).toBe('/');
  });
});

describe('destino do login', () => {
  it('guarda no sessionStorage e lê de volta', () => {
    saveReturnPath('/p/atlas?x=1');

    expect(sessionStorage.getItem('env.destino')).toBe('/p/atlas?x=1');
    expect(readReturnPath()).toBe('/p/atlas?x=1');

    clearReturnPath();
    expect(readReturnPath()).toBe('/');
  });

  it('depois de uma saída voluntária, apaga o destino e não grava outro até retomar', () => {
    saveReturnPath('/p/atlas');

    forgetReturnPath();

    expect(sessionStorage.getItem('env.destino')).toBeNull();
    saveReturnPath('/p/vega');
    expect(sessionStorage.getItem('env.destino')).toBeNull();

    resumeReturnPath();
    saveReturnPath('/p/vega');
    expect(readReturnPath()).toBe('/p/vega');
  });

  it('não confia no que está guardado', () => {
    sessionStorage.setItem('env.destino', '//site');

    expect(readReturnPath()).toBe('/');
  });
});

describe('saída em outra aba', () => {
  const announced = (scope: string) => JSON.stringify({ scope, at: Date.now() });

  beforeEach(() => {
    resumeReturnPath();
    clearReturnPath();
  });

  it('avisa as outras abas pelo armazenamento, com a conta que saiu', () => {
    announceSignOut('env.auth');

    expect(JSON.parse(localStorage.getItem('env.saiu') ?? 'null')).toMatchObject({
      scope: 'env.auth',
    });
  });

  it.each(['env.auth', 'all'])('a saída de %s faz esta aba parar de guardar o destino', (scope) => {
    followSignOut(announced(scope), 'env.auth');

    saveReturnPath('/p/atlas/historico');

    expect(readReturnPath()).toBe('/');
  });

  it('a saída de outra conta não muda nada: a sessão que expira volta à página em que estava', () => {
    followSignOut(announced(`env.auth.${'b'.repeat(32)}`), 'env.auth');

    saveReturnPath('/p/atlas/historico');

    expect(readReturnPath()).toBe('/p/atlas/historico');
  });

  it.each([null, '', 'não é json', '{"scope":1}'])('ignora o valor ilegível %j', (value) => {
    expect(() => followSignOut(value, 'env.auth')).not.toThrow();

    saveReturnPath('/p/atlas');

    expect(readReturnPath()).toBe('/p/atlas');
  });
});
