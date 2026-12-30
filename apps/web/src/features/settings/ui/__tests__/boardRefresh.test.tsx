// Tudo o que as Configurações gravam e o board mostra: ao voltar, ele não pode exibir o que
// estava em cache antes da mudança.
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BOARD_HYDRA, BOARD_VEGA, boardBackend } from '../../../../test/board';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { seedSession } from '../../../../test/session';
import { HYDRA_ENV, SERVER, settingsBackend, UI, VEGA_ENV } from '../../../../test/settings';
import type { SettingsPageSlug } from '../../utils/types';

const panel = (name: string) => within(screen.getByRole('region', { name }));
const dialog = async (name: string) => within(await screen.findByRole('dialog', { name }));

type App = ReturnType<typeof renderApp>;

// O caso, a subpágina em que ele acontece e o que a pessoa faz nela.
const ACTIONS: [string, SettingsPageSlug, (app: App) => Promise<void>][] = [
  [
    'criar um ambiente',
    'ambientes',
    async ({ user }) => {
      await user.click(panel('Ambientes').getByRole('button', { name: 'Novo ambiente' }));
      const modal = await dialog('Novo ambiente');
      await user.type(modal.getByRole('textbox', { name: 'Nome do ambiente' }), 'Lyra');
      await user.click(modal.getByRole('button', { name: 'Criar ambiente' }));
    },
  ],
  [
    'editar um ambiente',
    'ambientes',
    async ({ user }) => {
      await user.click(panel('Ambientes').getByRole('button', { name: 'Editar Vega' }));
      const modal = await dialog('Editar Vega');
      await user.click(modal.getByRole('button', { name: 'Salvar' }));
    },
  ],
  [
    'arquivar um ambiente',
    'ambientes',
    async ({ user }) => {
      await user.click(panel('Ambientes').getByRole('button', { name: 'Arquivar Vega' }));
      const modal = await dialog('Arquivar Vega');
      await user.click(modal.getByRole('button', { name: 'Arquivar ambiente' }));
    },
  ],
  [
    'criar um serviço',
    'servicos',
    async ({ user }) => {
      await user.click(panel('Serviços').getByRole('button', { name: 'Novo serviço' }));
      const modal = await dialog('Novo serviço');
      await user.type(modal.getByRole('textbox', { name: 'Nome do serviço' }), 'batch');
      await user.click(modal.getByRole('button', { name: 'Criar serviço' }));
    },
  ],
  [
    'editar um serviço',
    'servicos',
    async ({ user }) => {
      await user.click(panel('Serviços').getByRole('button', { name: 'Editar ui' }));
      const modal = await dialog('Editar serviço');
      await user.click(modal.getByRole('button', { name: 'Salvar' }));
    },
  ],
  [
    'reordenar os serviços',
    'servicos',
    async ({ user }) => {
      await user.click(panel('Serviços').getByRole('button', { name: 'Descer ui' }));
    },
  ],
  [
    'remover um serviço',
    'servicos',
    async ({ user }) => {
      await user.click(panel('Serviços').getByRole('button', { name: 'Remover ui' }));
      const modal = await dialog('Remover serviço');
      await user.click(modal.getByRole('button', { name: 'Remover serviço' }));
    },
  ],
  [
    'salvar as regras',
    'regras',
    async ({ user }) => {
      const rules = panel('Regras');
      await user.click(
        await rules.findByRole('switch', {
          name: 'Validar consistência de branch entre os serviços',
        }),
      );
      await user.click(rules.getByRole('button', { name: 'Salvar branches e reserva' }));
    },
  ],
];

describe('o board depois de uma gravação nas Configurações', () => {
  it.each(ACTIONS)('%s: ao voltar, o board não mostra o cache', async (_case, page, run) => {
    const board = boardBackend([BOARD_VEGA]);
    const settings = settingsBackend({
      environments: [HYDRA_ENV, VEGA_ENV],
      services: [UI, SERVER],
    });
    seedSession();
    meAnswers(MEMBER);
    projectsBackend([ATLAS]);
    const app = renderApp('/p/atlas');
    await screen.findByRole('link', { name: 'Vega' });
    await act(() => app.router.navigate(`/p/atlas/configuracoes/${page}`));
    // A lista do painel carregada; as regras esperam o próprio campo.
    if (page === 'ambientes') await screen.findByRole('button', { name: 'Editar Vega' });
    if (page === 'servicos') await screen.findByRole('button', { name: 'Editar ui' });

    if (page === 'regras') await screen.findByRole('region', { name: 'Regras' });

    await run(app);
    await waitFor(() => expect(settings.writes).toHaveLength(1));
    await waitFor(() => expect(app.client.isMutating()).toBe(0));

    board.set([BOARD_HYDRA]);
    const release = board.hold();
    await act(() => app.router.navigate('/p/atlas'));

    // Enquanto a resposta nova não chega, vale o carregando, e não o board de antes.
    expect(screen.getByText('Carregando ambientes')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Vega' })).not.toBeInTheDocument();
    release();
    expect(await screen.findByRole('link', { name: 'Hydra' })).toBeInTheDocument();
  });
});
