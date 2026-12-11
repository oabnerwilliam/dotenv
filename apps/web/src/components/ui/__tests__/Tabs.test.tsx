import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Tabs } from '../Tabs';

const TABS = [
  { value: 'codigo', label: 'Código', panel: <p>Conteúdo do código</p> },
  { value: 'tarefas', label: 'Tarefas', panel: <p>Conteúdo das tarefas</p> },
  { value: 'extra', label: 'Extra', panel: <p>Conteúdo extra</p> },
];

function Harness({
  initial = 'codigo',
  onChange,
}: {
  initial?: string;
  onChange?: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <Tabs
      label="Leituras"
      value={value}
      onValueChange={(next) => {
        onChange?.(next);
        setValue(next);
      }}
      tabs={TABS}
    />
  );
}

describe('Tabs', () => {
  it('tem a lista nomeada, as abas e o painel da aba marcada, ligados por ARIA', () => {
    render(<Harness />);

    const list = screen.getByRole('tablist', { name: 'Leituras' });
    const tabs = screen.getAllByRole('tab');
    expect(list).toContainElement(tabs[0]!);
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Código', 'Tarefas', 'Extra']);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[1]).toHaveAttribute('aria-selected', 'false');

    const panel = screen.getByRole('tabpanel', { name: 'Código' });
    expect(panel).toHaveTextContent('Conteúdo do código');
    expect(tabs[0]).toHaveAttribute('aria-controls', panel.id);
  });

  it('só o painel da aba marcada está na tela', () => {
    render(<Harness />);
    expect(screen.queryByText('Conteúdo das tarefas')).not.toBeInTheDocument();
  });

  it('clicar numa aba mostra o painel dela', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    await user.click(screen.getByRole('tab', { name: 'Tarefas' }));

    expect(screen.getByRole('tab', { name: 'Tarefas' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Tarefas' })).toHaveTextContent(
      'Conteúdo das tarefas',
    );
    expect(screen.queryByText('Conteúdo do código')).not.toBeInTheDocument();
    // O Radix avisa no clique e no foco: o mesmo valor, sem efeito colateral.
    expect(onChange).toHaveBeenLastCalledWith('tarefas');
  });

  it('só a aba marcada entra na ordem do Tab; o painel vem em seguida', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Harness />
        <button type="button">Depois</button>
      </>,
    );

    await user.tab();
    expect(screen.getByRole('tab', { name: 'Código' })).toHaveFocus();
    await user.tab();
    // O painel sem nada focável dentro também recebe o foco (padrão do WAI-ARIA).
    expect(screen.getByRole('tabpanel', { name: 'Código' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Depois' })).toHaveFocus();
  });

  it('setas movem o foco e marcam a aba, com volta ao início e ao fim', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Tarefas' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Tarefas' })).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Código' })).toHaveFocus();

    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Extra' })).toHaveFocus();
  });

  it('Home vai para a primeira aba e End para a última', async () => {
    const user = userEvent.setup();
    render(<Harness initial="tarefas" />);

    await user.tab();
    expect(screen.getByRole('tab', { name: 'Tarefas' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Extra' })).toHaveFocus();
    expect(screen.getByRole('tabpanel', { name: 'Extra' })).toBeInTheDocument();
    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Código' })).toHaveFocus();
    expect(screen.getByRole('tabpanel', { name: 'Código' })).toBeInTheDocument();
  });

  it('alvo de toque de 44px e aba marcada não só por cor', () => {
    render(<Harness />);
    const [first, second] = screen.getAllByRole('tab');
    expect(first).toHaveClass('min-h-11');
    // A marcada tem o sublinhado; a outra não.
    expect(first).toHaveClass('data-[state=active]:border-accent');
    expect(second).toHaveAttribute('data-state', 'inactive');
  });
});
