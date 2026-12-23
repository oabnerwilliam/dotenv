import { DURATION_LABEL } from '@env/shared';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../../../test/renderApp';

async function openLanding() {
  const app = renderApp('/');
  await screen.findByRole('heading', { level: 1, name: 'Qual ambiente está livre agora?' });
  return app;
}

/** A seção que o título nomeia. */
const section = (name: string) =>
  screen.getByRole('heading', { level: 2, name }).closest('section')!;

const titles = (element: HTMLElement) =>
  within(element)
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent);

describe('landing: as seções', () => {
  it('cada âncora do topo leva a uma seção da página', async () => {
    await openLanding();

    const links = within(screen.getByRole('navigation', { name: 'Seções' })).getAllByRole('link');

    for (const link of links) {
      expect(document.querySelector(link.getAttribute('href')!)).toBeInTheDocument();
    }
  });

  it('"hoje" mostra os três lugares onde se procura', async () => {
    await openLanding();

    const today = section('Hoje, descobrir se o ambiente está livre dá trabalho.');

    expect(today).toHaveAttribute('id', 'hoje');
    expect(titles(today)).toEqual(['GitHub', 'Jira', 'Slack']);
    expect(today).toHaveTextContent('Perguntar no canal e esperar alguém responder.');
    expect(today).toHaveTextContent('Com o .env, é uma olhada no board.');
  });

  it('"como funciona" tem três passos, em ordem', async () => {
    await openLanding();

    const steps = section('Três passos e o board aparece.');

    expect(steps).toHaveAttribute('id', 'como');
    expect(within(within(steps).getByRole('list')).getAllByRole('listitem')).toHaveLength(3);
    expect(titles(steps)).toEqual(['Conecte o GitHub', 'Conecte o Jira', 'Abra o board']);
  });

  it('"recursos" tem quatro blocos, sem a busca que o app não tem', async () => {
    await openLanding();

    const features = section('Do primeiro olhar à reserva, sem sair do board.');

    expect(features).toHaveAttribute('id', 'recursos');
    expect(titles(features)).toEqual([
      'Reservar, bloquear e liberar',
      'Histórico por dia',
      'Serviços alinhados',
      'Edição manual sem perda',
    ]);
    expect(features).not.toHaveTextContent('Busca');
  });

  it('o "Reservar" desenhado em "recursos" tem a cor de reservado', async () => {
    await openLanding();

    const features = section('Do primeiro olhar à reserva, sem sair do board.');

    expect(within(features).getByText('Reservar')).toHaveClass('text-reservado');
  });

  it('"resto do dia a dia" tem três colunas', async () => {
    await openLanding();

    expect(titles(section('E o resto do dia a dia.'))).toEqual([
      'Serviços alinhados',
      'Edição manual',
      'Histórico',
    ]);
  });

  it('os botões e chips de exemplo são só desenho: nada para clicar ou focar', async () => {
    await openLanding();

    for (const name of [
      'Hoje, descobrir se o ambiente está livre dá trabalho.',
      'Três passos e o board aparece.',
      'Do primeiro olhar à reserva, sem sair do board.',
      'E o resto do dia a dia.',
    ]) {
      expect(section(name).querySelector('a, button, input, [tabindex]')).toBeNull();
    }
  });
});

describe('landing: chamada final e rodapé', () => {
  it('a chamada final leva ao login', async () => {
    await openLanding();

    const cta = section('Pare de perguntar no canal.');

    expect(cta).toHaveAttribute('id', 'comecar');
    expect(within(cta).getByRole('link', { name: 'Começar agora' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(cta).toHaveTextContent('GitHub somente leitura. Token do Jira guardado criptografado.');
  });

  it('o rodapé liga para Sobre, Privacidade e Termos', async () => {
    await openLanding();

    const footer = screen.getByRole('contentinfo');
    const links = within(within(footer).getByRole('navigation', { name: 'Informações' }));

    expect(links.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/sobre',
      '/privacidade',
      '/termos',
    ]);
  });

  it('a página tem um único título principal', async () => {
    await openLanding();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});

// O texto não pode anunciar o que o app não faz (critério 5 da história).
describe('landing: o texto diz o que o app faz', () => {
  it('o status do ticket libera o ambiente, e não o marca como em uso', async () => {
    await openLanding();

    const steps = section('Três passos e o board aparece.');

    expect(steps).toHaveTextContent('escolha os status que liberam o ambiente');
    expect(steps).not.toHaveTextContent('contam como');
    expect(document.querySelector('#palco')).toHaveTextContent('passa a em uso sozinho');
  });

  it('o exemplo de serviço que diverge está numa feature, e não na main', async () => {
    await openLanding();

    const features = section('Do primeiro olhar à reserva, sem sair do board.');

    expect(features).toHaveTextContent('batchfeature/PTL-455');
    expect(features).not.toHaveTextContent('batchmain');
  });

  it('os prazos da reserva são os do app, e "restaurar" aparece no Dev', async () => {
    await openLanding();

    const features = section('Do primeiro olhar à reserva, sem sair do board.');

    for (const label of Object.values(DURATION_LABEL)) expect(features).toHaveTextContent(label);
    expect(features).toHaveTextContent('Responsável do ticket: Marina F. · restaurar');
  });
});
