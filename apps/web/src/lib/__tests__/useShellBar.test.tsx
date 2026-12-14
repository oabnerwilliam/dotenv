import { act, render, screen } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setReducedMotion } from '../../test/matchMedia';
import { useShellBar } from '../useShellBar';

function Bar() {
  const { ref, hidden, focusProps } = useShellBar();
  return (
    <header ref={ref} data-hidden={hidden} {...focusProps}>
      <button type="button">dentro</button>
    </header>
  );
}

const html = () => document.documentElement.style;
const hidden = () => screen.getByRole('banner').getAttribute('data-hidden');

function scrollTo(y: number) {
  act(() => {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
    window.dispatchEvent(new Event('scroll'));
  });
}

describe('useShellBar', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 64 });
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
  });
  afterEach(() => {
    // @ts-expect-error devolve o jsdom ao que era antes dos testes
    delete HTMLElement.prototype.offsetHeight;
    // @ts-expect-error idem
    delete window.scrollY;
  });

  it('esconde ao rolar para baixo e volta ao rolar para cima', () => {
    render(<Bar />);
    expect(hidden()).toBe('false');

    scrollTo(100);
    scrollTo(200);
    expect(hidden()).toBe('true');

    scrollTo(188);
    expect(hidden()).toBe('false');
  });

  it('publica --nav-height e --nav-offset em <html> e remove as duas ao desmontar', () => {
    const { unmount } = render(<Bar />);
    expect(html().getPropertyValue('--nav-height')).toBe('64px');
    expect(html().getPropertyValue('--nav-offset')).toBe('64px');

    scrollTo(100);
    scrollTo(200);
    expect(html().getPropertyValue('--nav-height')).toBe('64px');
    expect(html().getPropertyValue('--nav-offset')).toBe('0px');

    unmount();
    expect(html().getPropertyValue('--nav-height')).toBe('');
    expect(html().getPropertyValue('--nav-offset')).toBe('');
  });

  it('não esconde com o foco dentro da nav', () => {
    render(<Bar />);
    act(() => screen.getByRole('button', { name: 'dentro' }).focus());

    scrollTo(100);
    scrollTo(200);

    expect(hidden()).toBe('false');
  });

  it('foco num controle da nav escondida mostra a nav', () => {
    render(<Bar />);
    scrollTo(100);
    scrollTo(200);
    expect(hidden()).toBe('true');

    act(() => screen.getByRole('button', { name: 'dentro' }).focus());

    expect(hidden()).toBe('false');
  });

  // Os itens do menu do usuário ficam num portal: para o React continuam filhos da nav.
  it('não esconde com o foco num portal filho da nav', () => {
    function BarWithPortal() {
      const { ref, hidden, focusProps } = useShellBar();
      return (
        <header ref={ref} data-hidden={hidden} {...focusProps}>
          <button type="button">dentro</button>
          {createPortal(<button type="button">no portal</button>, document.body)}
        </header>
      );
    }
    render(<BarWithPortal />);
    act(() => screen.getByRole('button', { name: 'dentro' }).focus());
    act(() => screen.getByRole('button', { name: 'no portal' }).focus());

    scrollTo(100);
    scrollTo(200);

    expect(hidden()).toBe('false');
  });

  it('com movimento reduzido nunca esconde', () => {
    setReducedMotion(true);
    render(<Bar />);

    scrollTo(100);
    scrollTo(200);

    expect(hidden()).toBe('false');
    expect(html().getPropertyValue('--nav-offset')).toBe('64px');
  });
});
