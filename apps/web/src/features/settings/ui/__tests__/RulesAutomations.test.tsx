// As automações do projeto no painel Regras (fase 2, história 26): três chaves ligadas por padrão,
// numa seção com o próprio salvar.
import type { Rules } from '@env/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { seedSession } from '../../../../test/session';
import { DEFAULT_RULES, settingsBackend } from '../../../../test/settings';

const MARK = 'Deploy marca o ambiente livre como em uso';
const FILL = 'Preencher o ticket pela branch do deploy';
const FOLLOW = 'Dev acompanha o responsável do ticket';

async function open(rules: Partial<Rules> = {}, role: 'admin' | 'member' = 'admin') {
  seedSession();
  meAnswers({ ...MEMBER, role });
  projectsBackend([ATLAS]);
  const backend = settingsBackend({ rules: { ...DEFAULT_RULES, ...rules } });
  const app = renderApp('/p/atlas/configuracoes/regras');
  const section = within(await screen.findByRole('region', { name: 'Automações' }));
  return {
    ...app,
    backend,
    section,
    option: (name: string) => section.getByRole('switch', { name }),
    save: () => section.getByRole('button', { name: 'Salvar automações' }),
  };
}

describe('automações', () => {
  it('vêm ligadas, cada uma com o que ela faz', async () => {
    const app = await open();

    for (const name of [MARK, FILL, FOLLOW]) expect(app.option(name)).toBeChecked();
    expect(app.option(MARK)).not.toHaveAccessibleDescription();
    expect(app.option(FILL)).toHaveAccessibleDescription(
      'Só em ambiente que não está livre e ainda sem ticket. Vale no deploy, no “Usar” e no fim de uma reserva.',
    );
    expect(app.option(FOLLOW)).toHaveAccessibleDescription(
      'Desligado, o responsável aparece ao lado do Dev, com Restaurar.',
    );
    expect(app.save()).toHaveAttribute('aria-disabled', 'true');
  });

  it.each([
    [MARK, 'autoMarkInUse'],
    [FILL, 'autoFillTicket'],
    [FOLLOW, 'autoFollowAssignee'],
  ] as const)('desligar "%s" e salvar envia só essa mudança', async (name, field) => {
    const app = await open();

    await app.user.click(app.option(name));
    await app.user.click(app.save());

    await waitFor(() =>
      expect(app.section.getByRole('status')).toHaveTextContent('Automações salvas.'),
    );
    expect(app.backend.writes).toEqual([
      {
        method: 'PUT',
        path: '/projects/atlas/rules',
        body: { ...DEFAULT_RULES, [field]: false, version: 0 },
      },
    ]);
    expect(app.option(name)).not.toBeChecked();
  });

  it('descartar volta ao salvo', async () => {
    const app = await open({ autoMarkInUse: false });

    expect(app.option(MARK)).not.toBeChecked();
    await app.user.click(app.option(MARK));
    await app.user.click(app.section.getByRole('button', { name: 'Descartar automações' }));

    expect(app.option(MARK)).not.toBeChecked();
    expect(app.backend.writes).toEqual([]);
  });

  it('só com o teclado: Espaço desliga, Tab chega ao salvar e Enter grava', async () => {
    const app = await open();

    app.option(MARK).focus();
    await app.user.keyboard(' ');
    expect(app.option(MARK)).not.toBeChecked();
    await app.user.tab();
    expect(app.option(FILL)).toHaveFocus();
    await app.user.tab();
    expect(app.option(FOLLOW)).toHaveFocus();
    await app.user.tab();
    expect(app.save()).toHaveFocus();
    await app.user.keyboard('{Enter}');

    await waitFor(() => expect(app.backend.writes).toHaveLength(1));
    expect(app.save()).toHaveFocus();
  });

  it('sair com uma automação alterada pergunta antes', async () => {
    const app = await open();

    await app.user.click(app.option(FOLLOW));
    await app.user.click(
      within(screen.getByRole('navigation', { name: 'Seções do projeto' })).getByRole('link', {
        name: 'Serviços',
      }),
    );

    expect(
      await screen.findByRole('alertdialog', { name: 'Descartar alterações?' }),
    ).toBeInTheDocument();
    expect(app.path()).toBe('/p/atlas/configuracoes/regras');
  });

  it('membro vê as três desativadas e sem os botões', async () => {
    const app = await open({ autoFillTicket: false }, 'member');

    for (const name of [MARK, FILL, FOLLOW]) expect(app.option(name)).toBeDisabled();
    expect(app.option(FILL)).not.toBeChecked();
    expect(app.section.queryByRole('button', { name: 'Salvar automações' })).toBeNull();
  });
});
