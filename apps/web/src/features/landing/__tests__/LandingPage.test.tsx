import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { setReducedMotion } from '../../../test/matchMedia';
import { renderApp } from '../../../test/renderApp';

async function openLanding() {
  const app = renderApp('/');
  await screen.findByRole('heading', { level: 1, name: 'Qual ambiente está livre agora?' });
  return app;
}

describe('landing: topo e primeira dobra', () => {
  it('os dois "Começar" levam ao login', async () => {
    await openLanding();

    const links = screen.getAllByRole('link', { name: 'Começar' });

    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute('href', '/login');
  });

  it('o topo liga para as seções da página', async () => {
    await openLanding();

    const nav = screen.getByRole('navigation', { name: 'Seções' });

    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Por quê', '#hoje'],
      ['Estados', '#palco'],
      ['Como funciona', '#como'],
      ['Recursos', '#recursos'],
    ]);
    expect(screen.getByRole('link', { name: 'Ver os estados' })).toHaveAttribute('href', '#palco');
  });

  it('o board de exemplo fica fora do leitor de tela e sem nada focável', async () => {
    await openLanding();

    const hero = document.querySelector<HTMLElement>('.landing-hero')!;
    const note = within(hero).getByText('Dados de exemplo.');
    const mock = note.previousElementSibling;

    expect(mock).toHaveAttribute('aria-hidden', 'true');
    expect(mock).toHaveTextContent('2 em uso');
    expect(mock).toHaveTextContent('3/4 · batch diverge');
    expect(mock?.querySelector('a, button, [tabindex]')).toBeNull();
  });

  it('usa dotenv no título da aba e não anuncia a busca', async () => {
    await openLanding();

    expect(document.title).toBe('dotenv');
    expect(screen.queryByText(/⌘K/)).not.toBeInTheDocument();
  });
});

const away = () => document.querySelector<HTMLElement>('.landing-away')!;
const progress = () => document.querySelector('.landing-progress');

describe('landing: cortina e barra de progresso', () => {
  it('o topo e a barra acompanham a rolagem, a partir do estado inicial', async () => {
    await openLanding();

    expect(away().style.transform).toBe('scale(1) translateY(0px)');
    expect(away().style.opacity).toBe('1');
    expect(progress()).toHaveAttribute('aria-hidden', 'true');
  });

  it('com movimento reduzido, o topo fica parado e a barra não aparece', async () => {
    setReducedMotion(true);

    await openLanding();

    expect(away().getAttribute('style')).toBeNull();
    expect(progress()).not.toBeInTheDocument();
  });
});
