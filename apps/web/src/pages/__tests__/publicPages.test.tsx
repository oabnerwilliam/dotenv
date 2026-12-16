import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { MEMBER, ME_URL, meAnswers, renderApp } from '../../test/renderApp';
import { server } from '../../test/server';
import { seedSession, storedSession } from '../../test/session';

const PAGES = [
  ['/sobre', 'dotenv', 'dotenv'],
  ['/privacidade', 'Política de privacidade', 'Política de privacidade · dotenv'],
  ['/termos', 'Termos de serviço', 'Termos de serviço · dotenv'],
] as const;

const title = (name: string) => screen.findByRole('heading', { level: 1, name });

describe('páginas públicas', () => {
  it.each(PAGES)('%s abre sem sessão, com os links entre as três', async (path, name, tab) => {
    const app = renderApp(path);

    expect(await title(name)).toBeInTheDocument();
    expect(app.path()).toBe(path);
    await waitFor(() => expect(document.title).toBe(tab));

    const nav = screen.getByRole('navigation', { name: 'Informações' });
    expect(within(nav).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(
      PAGES.map(([href]) => href),
    );
  });

  it('leva de uma página à outra pelo link', async () => {
    const app = renderApp('/sobre');
    await title('dotenv');

    await app.user.click(screen.getByRole('link', { name: 'Termos de serviço' }));

    expect(await title('Termos de serviço')).toBeInTheDocument();
    expect(app.path()).toBe('/termos');
  });

  it('ao trocar de página, volta ao topo: os links ficam no fim do texto', async () => {
    // No Chromium atual o `scrollTo` devolve uma Promise: ela não pode virar a limpeza do efeito.
    const scrollTo = vi
      .spyOn(window, 'scrollTo')
      .mockImplementation(() => Promise.resolve() as unknown as void);
    const app = renderApp('/sobre');
    await title('dotenv');
    scrollTo.mockClear();

    await app.user.click(screen.getByRole('link', { name: 'Termos de serviço' }));
    await title('Termos de serviço');

    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith(0, 0));
    scrollTo.mockRestore();
  });

  it('a política mostra o responsável e o e-mail de contato como link', async () => {
    renderApp('/privacidade');
    await title('Política de privacidade');

    expect(screen.getByText(/O responsável é/)).toHaveTextContent('Responsável de exemplo');
    for (const link of screen.getAllByRole('link', { name: 'contato@acme.example' })) {
      expect(link).toHaveAttribute('href', 'mailto:contato@acme.example');
    }
  });

  it('com a pessoa logada, abre sem redirecionar', async () => {
    seedSession();
    meAnswers(MEMBER);

    const app = renderApp('/privacidade');

    expect(await title('Política de privacidade')).toBeInTheDocument();
    expect(app.path()).toBe('/privacidade');
    expect(storedSession()).not.toBeNull();
  });

  it('com a API fora do ar, a página aparece assim mesmo', async () => {
    seedSession();
    server.use(http.get(ME_URL, () => HttpResponse.error()));

    renderApp('/sobre');

    expect(await title('dotenv')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
