import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setNarrow } from '../../test/matchMedia';
import { clampSidebarWidth } from '../useSidebar';

/** Importa o módulo de novo: é o mesmo que recarregar a página, que recria o store. */
async function load() {
  vi.resetModules();
  const module = await import('../useSidebar');
  return { ...module, sidebar: renderHook(() => module.useSidebar()).result };
}

const saved = () => JSON.parse(localStorage.getItem('env.sidebar') ?? 'null') as unknown;

describe('useSidebar', () => {
  afterEach(() => vi.restoreAllMocks());

  it('alternar grava a escolha e ela vale numa nova carga', async () => {
    const first = await load();
    expect(first.sidebar.current.collapsed).toBe(false);

    act(() => first.sidebar.current.toggle());

    expect(first.sidebar.current.collapsed).toBe(true);
    // Só a escolha e a largura são guardadas.
    expect(saved()).toEqual({ state: { choice: 'collapsed', width: null }, version: 0 });

    const second = await load();
    expect(second.sidebar.current.collapsed).toBe(true);

    act(() => second.sidebar.current.toggle());
    const third = await load();
    expect(third.sidebar.current.collapsed).toBe(false);
  });

  it('sem escolha salva, segue a largura da tela', async () => {
    const { sidebar } = await load();
    expect(sidebar.current.collapsed).toBe(false);

    act(() => setNarrow(true));
    expect(sidebar.current.collapsed).toBe(true);
    expect(saved()).toBeNull();

    // Uma escolha só: aberto na tela estreita, continua aberto na larga e de volta.
    act(() => sidebar.current.toggle());
    expect(sidebar.current.collapsed).toBe(false);
    act(() => setNarrow(false));
    expect(sidebar.current.collapsed).toBe(false);
    act(() => setNarrow(true));
    expect(sidebar.current.collapsed).toBe(false);
  });

  it.each(['{isto não é json', '"texto"', 'null', '{"state":{"choice":"metade"},"version":0}'])(
    'armazenamento que falha ou valor corrompido não derruba o app: %s',
    async (corrupted) => {
      localStorage.setItem('env.sidebar', corrupted);
      setNarrow(true);

      const { sidebar } = await load();

      // Como se nada estivesse salvo: vale a largura.
      expect(sidebar.current.collapsed).toBe(true);
      act(() => sidebar.current.toggle());
      expect(sidebar.current.collapsed).toBe(false);
    },
  );

  it('armazenamento bloqueado não derruba o app, e a escolha vale até recarregar', async () => {
    const blocked = () => {
      throw new DOMException('bloqueado', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);

    const { sidebar, useSidebarStore } = await load();
    expect(sidebar.current.collapsed).toBe(false);

    act(() => sidebar.current.toggle());

    expect(sidebar.current.collapsed).toBe(true);
    expect(() => useSidebarStore.persist.clearStorage()).not.toThrow();
  });

  describe('largura', () => {
    it('grava e vale numa nova carga', async () => {
      const first = await load();
      expect(first.sidebar.current.width).toBe(244);

      act(() => first.sidebar.current.setWidth(300));
      expect(saved()).toEqual({ state: { choice: null, width: 300 }, version: 0 });

      const second = await load();
      expect(second.sidebar.current.width).toBe(300);
    });

    it.each([
      ['"abc"', '"abc"'],
      ['NaN', 'null'],
      ['-5', '-5'],
      ['99999', '99999'],
      ['decimal', '300.5'],
      ['abaixo do mínimo', '100'],
      ['null', 'null'],
      ['objeto', '{}'],
    ])('valor inválido volta ao padrão: %s', async (_name, raw) => {
      localStorage.setItem('env.sidebar', `{"state":{"choice":null,"width":${raw}},"version":0}`);

      const { sidebar } = await load();

      expect(sidebar.current.width).toBe(244);
    });

    it('armazenamento bloqueado não derruba, e a largura vale até recarregar', async () => {
      const blocked = () => {
        throw new DOMException('bloqueado', 'SecurityError');
      };
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);

      const { sidebar } = await load();
      act(() => sidebar.current.setWidth(320));

      expect(sidebar.current.width).toBe(320);
    });

    it('recolher e expandir não apagam a largura', async () => {
      const { sidebar } = await load();
      act(() => sidebar.current.setWidth(300));

      act(() => sidebar.current.toggle());
      act(() => sidebar.current.toggle());

      expect(sidebar.current.width).toBe(300);
    });

    it('null volta ao padrão e apaga o guardado', async () => {
      const { sidebar } = await load();
      act(() => sidebar.current.setWidth(300));

      act(() => sidebar.current.setWidth(null));

      expect(sidebar.current.width).toBe(244);
      expect(saved()).toEqual({ state: { choice: null, width: null }, version: 0 });
    });

    it('clampSidebarWidth respeita os limites e a janela', () => {
      expect(clampSidebarWidth(100, 1280)).toBe(244);
      expect(clampSidebarWidth(999, 1280)).toBe(360);
      expect(clampSidebarWidth(300, 1280)).toBe(300);
      expect(clampSidebarWidth(360, 800)).toBe(320);
      expect(clampSidebarWidth(360, 700)).toBe(244);
    });
  });
});
