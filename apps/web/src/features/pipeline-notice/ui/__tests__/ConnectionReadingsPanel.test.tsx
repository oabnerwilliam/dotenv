import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { NOTICE_URL, noticeBackend, READING } from '../../../../test/pipelineNotice';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';
import { TICKET_READING, ticketReadingBackend } from '../../../../test/ticketReading';

async function open(search = '') {
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  const app = renderApp(`/p/atlas/configuracoes/leituras${search}`);
  await screen.findByRole('heading', { level: 1, name: 'Leituras das conexões' });
  return app;
}

describe('painel Leituras das conexões', () => {
  it('abre na aba Código, com as duas abas e o painel nomeado pelo título', async () => {
    noticeBackend({ reading: READING });
    await open();

    expect(
      await screen.findByRole('region', { name: 'Leituras das conexões' }),
    ).toBeInTheDocument();
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Código', 'Tarefas']);
    expect(screen.getByRole('tab', { name: 'Código' })).toHaveAttribute('aria-selected', 'true');
    expect(await within(screen.getByRole('tabpanel')).findAllByText('Lido')).not.toHaveLength(0);
  });

  it('a aba Tarefas vem do endereço e a de Código não é consultada', async () => {
    const notice = noticeBackend({ reading: READING });
    ticketReadingBackend(TICKET_READING);
    await open('?leitura=tarefas');

    expect(screen.getByRole('tab', { name: 'Tarefas' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('3 tickets acompanhados')).toBeInTheDocument();
    expect(notice.calls.reads).toBe(0);
  });

  it('valor desconhecido no endereço abre Código', async () => {
    noticeBackend({ reading: READING });
    await open('?leitura=outra');

    expect(screen.getByRole('tab', { name: 'Código' })).toHaveAttribute('aria-selected', 'true');
  });

  it('clicar em Tarefas troca o painel e grava a aba no endereço, sem empilhar o histórico', async () => {
    noticeBackend({ reading: READING });
    ticketReadingBackend(TICKET_READING);
    const { user, router } = await open();

    await user.click(screen.getByRole('tab', { name: 'Tarefas' }));

    expect(await screen.findByText('3 tickets acompanhados')).toBeInTheDocument();
    expect(screen.queryByText('acme/atlas-server')).not.toBeInTheDocument();
    expect(router.state.location.search).toBe('?leitura=tarefas');
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('voltar a Código tira a aba do endereço', async () => {
    noticeBackend({ reading: READING });
    ticketReadingBackend(TICKET_READING);
    const { user, router } = await open('?leitura=tarefas');

    await user.click(screen.getByRole('tab', { name: 'Código' }));

    expect(await screen.findByText('acme/atlas-server')).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
  });

  it('as setas trocam de aba pelo teclado', async () => {
    noticeBackend({ reading: READING });
    ticketReadingBackend(TICKET_READING);
    const { user } = await open();

    await user.click(screen.getByRole('tab', { name: 'Código' }));
    await user.keyboard('{ArrowRight}');

    expect(screen.getByRole('tab', { name: 'Tarefas' })).toHaveFocus();
    expect(await screen.findByText('3 tickets acompanhados')).toBeInTheDocument();

    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Código' })).toHaveFocus();
    expect(await screen.findByText('acme/atlas-server')).toBeInTheDocument();
  });

  it('a falha de uma leitura não esconde a outra', async () => {
    server.use(
      http.get(NOTICE_URL, () =>
        HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 }),
      ),
    );
    ticketReadingBackend(TICKET_READING);
    const { user } = await open();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as leituras do código',
    );
    await user.click(screen.getByRole('tab', { name: 'Tarefas' }));
    expect(await screen.findByText('3 tickets acompanhados')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
