import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Select } from '../Select';

vi.mock('../../../lib/csp', () => ({ cspNonce: 'nonce-de-teste' }));

const OPTIONS = [
  { value: 'migracao', label: 'Migração de banco' },
  { value: 'deploy', label: 'Deploy quebrado' },
  { value: 'infra', label: 'Manutenção de infra' },
];

type Props = Partial<Parameters<typeof Select>[0]>;

/** O `Select` é controlado: o teste guarda o valor como a tela faria. */
function Controlled({ onValueChange, ...props }: Props) {
  const [value, setValue] = useState('deploy');
  return (
    <Select
      label="Motivo"
      options={OPTIONS}
      {...props}
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onValueChange?.(next);
      }}
    />
  );
}

const trigger = () => screen.getByRole('combobox', { name: 'Motivo' });

describe('Select', () => {
  // Sem o nonce, a CSP do app publicado barra o estilo que o Radix cria na lista.
  it('o estilo da lista aberta leva o nonce da página', async () => {
    const user = userEvent.setup();
    render(<Controlled />);

    await user.click(trigger());
    await screen.findByRole('option', { name: 'Deploy quebrado' });

    const style = [...document.querySelectorAll('style')].find((element) =>
      element.textContent.includes('data-radix-select-viewport'),
    );
    expect(style).toHaveAttribute('nonce', 'nonce-de-teste');
  });

  it('abre com Enter, escolhe com setas e Enter', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Controlled onValueChange={onValueChange} />);
    expect(trigger()).toHaveTextContent('Deploy quebrado');

    await user.tab();
    await user.keyboard('{Enter}');
    const current = await screen.findByRole('option', { name: 'Deploy quebrado' });
    await waitFor(() => expect(current).toHaveFocus());

    await user.keyboard('{ArrowDown}');
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'Manutenção de infra' })).toHaveFocus(),
    );
    await user.keyboard('{Enter}');

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('infra');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger()).toHaveTextContent('Manutenção de infra');
  });

  it('a opção atual vem marcada', async () => {
    const user = userEvent.setup();
    render(<Controlled />);

    await user.tab();
    await user.keyboard('{Enter}');
    const current = await screen.findByRole('option', { name: 'Deploy quebrado' });

    await waitFor(() => expect(current).toHaveAttribute('aria-selected', 'true'));
    expect(screen.getByRole('option', { name: 'Migração de banco' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
  });

  it('Esc fecha sem mudar e devolve o foco ao gatilho', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Controlled onValueChange={onValueChange} />);

    await user.tab();
    await user.keyboard('{Enter}');
    const current = await screen.findByRole('option', { name: 'Deploy quebrado' });
    await waitFor(() => expect(current).toHaveFocus());
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger()).toHaveFocus());
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('o rótulo nomeia o combobox mesmo escondido', () => {
    render(<Controlled hideLabel />);

    expect(trigger()).toBeInTheDocument();
    expect(screen.getByText('Motivo')).toHaveClass('sr-only');
  });

  it('erro marca e descreve o campo', () => {
    render(<Controlled error="Escolha um motivo" />);

    expect(trigger()).toHaveAttribute('aria-invalid', 'true');
    expect(trigger()).toHaveAccessibleDescription('Escolha um motivo');
  });

  it('sem erro não há aria-invalid nem descrição', () => {
    render(<Controlled />);

    expect(trigger()).not.toHaveAttribute('aria-invalid');
    expect(trigger()).not.toHaveAttribute('aria-describedby');
  });

  it('desativado não abre', async () => {
    const user = userEvent.setup();
    render(<Controlled disabled />);

    await user.click(trigger());
    trigger().focus();
    await user.keyboard('{Enter}');

    expect(trigger()).toBeDisabled();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('no seletor compacto, o gatilho tem 44px e o prefixo não entra no nome', () => {
    render(<Controlled compact prefix="~/motivos/" />);

    expect(trigger()).toHaveClass('h-11');
    expect(screen.getByText('~/motivos/')).toHaveAttribute('aria-hidden', 'true');
    expect(trigger()).toHaveTextContent('~/motivos/Deploy quebrado');
  });

  it('no seletor compacto, digitar uma letra com a lista fechada não troca o valor', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Controlled compact onValueChange={onValueChange} />);

    await user.tab();
    await user.keyboard('m');

    expect(onValueChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveTextContent('Deploy quebrado');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it.each([
    ['Enter', '{Enter}'],
    ['espaço', ' '],
    ['seta para baixo', '{ArrowDown}'],
    ['seta para cima', '{ArrowUp}'],
  ])('no seletor compacto, %s abre a lista', async (_name, key) => {
    const user = userEvent.setup();
    render(<Controlled compact />);

    await user.tab();
    await user.keyboard(key);

    expect(await screen.findByRole('listbox')).toBeInTheDocument();
  });

  it('no seletor de formulário, digitar uma letra continua escolhendo', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Controlled onValueChange={onValueChange} />);

    await user.tab();
    await user.keyboard('m');

    // A busca começa depois da opção atual: o próximo "M" é "Manutenção de infra".
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('infra');
  });

  it('sem escolha, mostra o texto de reserva', () => {
    render(
      <Select
        label="Motivo"
        value=""
        placeholder="escolher"
        onValueChange={() => {}}
        options={OPTIONS}
      />,
    );

    expect(trigger()).toHaveTextContent('escolher');
    expect(screen.getByText('escolher').parentElement).toHaveClass('text-fg-muted');
  });

  it('o ref foca o gatilho e o onBlur só avisa quando o foco sai do controle', async () => {
    const user = userEvent.setup();
    const ref = createRef<HTMLButtonElement>();
    const onBlur = vi.fn();
    render(<Controlled ref={ref} onBlur={onBlur} />);

    ref.current?.focus();
    expect(trigger()).toHaveFocus();

    // Abrir a lista leva o foco para dentro dela: o campo ainda está em uso.
    await user.keyboard('{Enter}');
    const current = await screen.findByRole('option', { name: 'Deploy quebrado' });
    await waitFor(() => expect(current).toHaveFocus());
    expect(onBlur).not.toHaveBeenCalled();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger()).toHaveFocus());
    await user.tab();
    expect(onBlur).toHaveBeenCalledOnce();
  });

  it('lista vazia mostra a mensagem em vez de uma caixa em branco', async () => {
    const user = userEvent.setup();
    render(<Controlled options={[]} value="" placeholder="Escolha" emptyText="Nenhum motivo." />);

    await user.click(trigger());

    expect(await screen.findByText('Nenhum motivo.')).toBeVisible();
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });

  it('lista vazia, sem texto próprio, usa a mensagem padrão', async () => {
    const user = userEvent.setup();
    render(<Controlled options={[]} />);

    await user.click(trigger());

    expect(await screen.findByText('Nenhuma opção.')).toBeVisible();
  });

  describe('linha de ação', () => {
    async function openList(user: ReturnType<typeof userEvent.setup>) {
      await user.click(trigger());
      await screen.findByRole('listbox');
    }

    it('fica no fim, num grupo "Ações", e não troca o valor', async () => {
      const user = userEvent.setup();
      const onValueChange = vi.fn();
      const onSelect = vi.fn();
      render(
        <Controlled onValueChange={onValueChange} action={{ label: 'Novo motivo', onSelect }} />,
      );
      await openList(user);

      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
        'Migração de banco',
        'Deploy quebrado',
        'Manutenção de infra',
        'Novo motivo',
      ]);
      // O leitor de tela ouve que a linha é uma ação, não mais um motivo.
      const actions = screen.getByRole('group', { name: 'Ações' });
      expect(actions).toContainElement(screen.getByRole('option', { name: 'Novo motivo' }));

      await user.click(screen.getByRole('option', { name: 'Novo motivo' }));

      await waitFor(() => expect(onSelect).toHaveBeenCalledTimes(1));
      expect(onValueChange).not.toHaveBeenCalled();
      expect(trigger()).toHaveTextContent('Deploy quebrado');
    });

    it('escolhida uma vez, não dispara de novo ao reabrir e fechar com Esc', async () => {
      const user = userEvent.setup();
      const onSelect = vi.fn();
      render(<Controlled action={{ label: 'Novo motivo', onSelect }} />);
      await openList(user);
      await user.click(screen.getByRole('option', { name: 'Novo motivo' }));
      await waitFor(() => expect(onSelect).toHaveBeenCalledTimes(1));

      await openList(user);
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());

      expect(onSelect).toHaveBeenCalledTimes(1);
    });

    it('sem opções, mostra só a ação: sem separador e sem o texto de vazio', async () => {
      const user = userEvent.setup();
      render(<Controlled options={[]} action={{ label: 'Novo motivo', onSelect: vi.fn() }} />);
      await openList(user);

      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
        'Novo motivo',
      ]);
      expect(screen.getByRole('listbox').querySelector('[role="separator"]')).toBeNull();
      expect(screen.queryByText('Nenhuma opção.')).not.toBeInTheDocument();
    });
  });
});
