import { act, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { setReducedMotion } from '../../../test/matchMedia';
import { renderApp } from '../../../test/renderApp';

const BATCH_WARNING = 'O batch está na feature do PTL-455, e os outros na do PTL-482.';

/** Observador de mentira: o teste diz qual bloco chegou ao meio da janela. */
let notify: IntersectionObserverCallback | undefined;

function installObserver() {
  globalThis.IntersectionObserver = class {
    constructor(callback: IntersectionObserverCallback) {
      notify = callback;
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
}

function reach(step: number) {
  const target = document.querySelector(`[data-step="${step}"]`)!;
  act(() => {
    notify!(
      [{ isIntersecting: true, target } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
  });
}

afterEach(() => {
  notify = undefined;
  delete (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver;
});

async function openLanding() {
  const app = renderApp('/');
  await screen.findByRole('heading', { level: 1, name: 'Qual ambiente está livre agora?' });
  return app;
}

const panel = () => document.querySelector<HTMLElement>('.landing-panel')!;
/** O card à vista: o painel também guarda, invisível, o mais alto, que reserva a altura. */
const card = () => document.querySelector<HTMLElement>('.landing-live')!;

describe('landing: o palco dos quatro estados', () => {
  it('os quatro estados são lidos nos textos, e o painel fica fora do leitor de tela', async () => {
    await openLanding();

    const section = screen
      .getByRole('heading', { level: 2, name: 'Um ambiente, quatro estados.' })
      .closest('section')!;

    expect(
      within(section)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual([
      'Livre: pode usar.',
      'Reservado: alguém marcou.',
      'Em uso: o deploy conta a história.',
      'Bloqueado: pausa avisada.',
    ]);
    expect(panel().closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('começa em livre, com o "Reservar ambiente" só desenhado', async () => {
    await openLanding();

    expect(panel()).toHaveAttribute('data-status', 'livre');
    expect(card()).toHaveTextContent('Reservar ambiente');
    // A mesma cor do botão do app: a do status para onde o ambiente vai.
    expect(within(card()).getByText('Reservar ambiente')).toHaveClass('text-reservado');
    expect(panel().querySelector('a, button, [tabindex]')).toBeNull();
  });

  it('troca o card quando outro bloco chega ao meio da janela', async () => {
    installObserver();
    setReducedMotion(true);
    await openLanding();

    reach(2);

    expect(panel()).toHaveAttribute('data-status', 'uso');
    expect(card()).toHaveTextContent(BATCH_WARNING);
    expect(card()).toHaveTextContent('Marina F.');
    expect(card()).not.toHaveTextContent('Reservar ambiente');
    expect(document.querySelector('[data-step="2"]')).toHaveAttribute('data-active', 'true');
    expect(document.querySelector('[data-step="0"]')).toHaveAttribute('data-active', 'false');
  });

  it('com movimento, o card novo entra com o conteúdo do estado', async () => {
    installObserver();
    await openLanding();

    reach(3);

    expect(panel()).toHaveAttribute('data-status', 'bloqueado');
    expect(card()).toHaveTextContent('Migração de banco em andamento');
  });
});
