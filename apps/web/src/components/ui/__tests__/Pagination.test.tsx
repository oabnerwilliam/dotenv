import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Pagination } from '../Pagination';

const nav = () => screen.getByRole('navigation', { name: 'Páginas da lista' });
const button = (name: string) => within(nav()).getByRole('button', { name });
const numbers = () =>
  within(nav())
    .getAllByRole('button', { name: /^Página \d+$/ })
    .map((item) => item.textContent);

function setup(page: number, pages: number, busy = false) {
  const onPage = vi.fn();
  render(
    <Pagination label="Páginas da lista" page={page} pages={pages} busy={busy} onPage={onPage} />,
  );
  return { onPage, user: userEvent.setup() };
}

// Com o estado de verdade, para ver o que acontece com o foco.
function Controlled({ start, pages }: { start: number; pages: number }) {
  const [page, setPage] = useState(start);
  return <Pagination label="Páginas da lista" page={page} pages={pages} onPage={setPage} />;
}

describe('Pagination', () => {
  it('com uma página só não aparece', () => {
    setup(1, 1);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('mostra Anterior, os números e Próxima, com a atual marcada', () => {
    setup(2, 3);

    expect(numbers()).toEqual(['1', '2', '3']);
    expect(button('Página 2')).toHaveAttribute('aria-current', 'page');
    expect(button('Página 1')).not.toHaveAttribute('aria-current');
    expect(button('Anterior')).toHaveAttribute('aria-disabled', 'false');
    expect(button('Próxima')).toHaveAttribute('aria-disabled', 'false');
  });

  it('com muitas páginas, pula com reticências que o leitor de tela não lê', () => {
    setup(5, 20);

    expect(numbers()).toEqual(['1', '4', '5', '6', '20']);
    for (const gap of within(nav()).getAllByText('…')) {
      expect(gap).toHaveAttribute('aria-hidden', 'true');
    }
    // A forma curta (painel estreito) diz onde se está.
    expect(within(nav()).getByText('Página 5 de 20')).toBeInTheDocument();
  });

  it('avança, volta e pula por clique', async () => {
    const { onPage, user } = setup(5, 20);

    await user.click(button('Próxima'));
    await user.click(button('Anterior'));
    await user.click(button('Página 20'));
    await user.click(button('Página 5'));

    // A atual não pede de novo.
    expect(onPage.mock.calls).toEqual([[6], [4], [20]]);
  });

  it.each([
    [1, 'Anterior'],
    [3, 'Próxima'],
  ])('na ponta (página %i), %s fica desativado sem sair do teclado', async (page, name) => {
    const { onPage, user } = setup(page, 3);

    await user.click(button(name));

    expect(button(name)).toHaveAttribute('aria-disabled', 'true');
    expect(button(name)).not.toHaveAttribute('disabled');
    expect(onPage).not.toHaveBeenCalled();
  });

  it('carregando a página, nenhum botão responde', async () => {
    const { onPage, user } = setup(2, 3, true);

    for (const item of within(nav()).getAllByRole('button')) {
      expect(item).toHaveAttribute('aria-disabled', 'true');
      await user.click(item);
    }
    expect(onPage).not.toHaveBeenCalled();
  });

  it('por teclado, o foco fica no botão acionado', async () => {
    const user = userEvent.setup();
    render(<Controlled start={1} pages={3} />);

    button('Próxima').focus();
    await user.keyboard('{Enter}');

    expect(button('Página 2')).toHaveAttribute('aria-current', 'page');
    expect(button('Próxima')).toHaveFocus();
  });

  it.each([
    [2, 3, 'Próxima', 'Página 3'],
    [2, 3, 'Anterior', 'Página 1'],
  ])('chegando na ponta, o foco vai ao número (%s)', async (start, pages, name, target) => {
    const user = userEvent.setup();
    render(<Controlled start={start} pages={pages} />);

    button(name).focus();
    await user.keyboard(' ');

    expect(button(target)).toHaveFocus();
  });

  it('o número acionado continua com o foco quando a janela anda', async () => {
    const user = userEvent.setup();
    render(<Controlled start={5} pages={20} />);

    button('Página 6').focus();
    await user.keyboard('{Enter}');

    expect(numbers()).toEqual(['1', '5', '6', '7', '20']);
    expect(button('Página 6')).toHaveFocus();
  });
});
