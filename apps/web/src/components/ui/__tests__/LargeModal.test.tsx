import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AnimatePresence } from 'motion/react';
import { createRef, useRef, useState, type ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { setReducedMotion } from '../../../test/matchMedia';
import { LargeModal } from '../LargeModal';

type Props = ComponentProps<typeof LargeModal>;

/** O modal aberto por um botão, como o board abre o ambiente. */
function Screen(props: Partial<Props>) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Ver Lyra
      </button>
      <LargeModal
        open={open}
        onOpenChange={setOpen}
        label="Ambiente Lyra"
        status="uso"
        header={<p>atlas</p>}
        headerActions={<button type="button">Copiar</button>}
        footer={<button type="button">Salvar</button>}
        closeRef={closeRef}
        {...props}
      >
        <a href="#ticket">AC-1234</a>
      </LargeModal>
    </>
  );
}

async function openModal(props: Partial<Props> = {}) {
  const user = userEvent.setup();
  render(<Screen {...props} />);
  await user.click(screen.getByRole('button', { name: 'Ver Lyra' }));
  return user;
}

function renderOpen(props: Partial<Props> = {}) {
  const onOpenChange = vi.fn();
  render(
    <LargeModal
      open
      onOpenChange={onOpenChange}
      label="Ambiente Vega"
      header="Cabeçalho"
      closeRef={createRef<HTMLButtonElement>()}
      {...props}
    >
      {props.children ?? 'Corpo'}
    </LargeModal>,
  );
  return { user: userEvent.setup(), onOpenChange };
}

const close = () => screen.getByRole('button', { name: 'Fechar' });

/** Como o board: fechar desmonta o modal, dentro de um `AnimatePresence`. */
function Unmounting() {
  const [open, setOpen] = useState(true);
  const closeRef = useRef<HTMLButtonElement>(null);
  return (
    <AnimatePresence>
      {open && (
        <LargeModal
          key="modal"
          open
          onOpenChange={setOpen}
          label="Ambiente Lyra"
          header="atlas"
          closeRef={closeRef}
        >
          Corpo
        </LargeModal>
      )}
    </AnimatePresence>
  );
}

describe('LargeModal', () => {
  it('é um diálogo nomeado pelo label e expõe data-status', async () => {
    await openModal();

    const dialog = screen.getByRole('dialog', { name: 'Ambiente Lyra' });
    expect(dialog).toHaveAttribute('data-status', 'uso');
    expect(screen.getByRole('heading', { name: 'Ambiente Lyra' })).toHaveClass('sr-only');
    expect(screen.getByText('atlas')).toBeInTheDocument();
  });

  it('sem status não há data-status', () => {
    renderOpen();

    expect(screen.getByRole('dialog')).not.toHaveAttribute('data-status');
  });

  it('o foco inicial é o "Fechar", mesmo com ações antes dele', async () => {
    const user = await openModal();

    await waitFor(() => expect(close()).toHaveFocus());
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Copiar' })).toHaveFocus();
  });

  it('Esc fecha', async () => {
    const { user, onOpenChange } = renderOpen();

    await user.keyboard('{Escape}');

    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('Esc num combobox com a lista aberta não fecha o modal', async () => {
    const { user, onOpenChange } = renderOpen({
      children: (
        <input role="combobox" aria-label="Chave" aria-controls="lista" aria-expanded="true" />
      ),
    });
    await user.click(screen.getByRole('combobox', { name: 'Chave' }));

    await user.keyboard('{Escape}');

    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('o X fecha', async () => {
    const { user, onOpenChange } = renderOpen();

    await user.click(close());

    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('clique no scrim fecha, clique dentro não', async () => {
    const { user, onOpenChange } = renderOpen();

    await user.click(screen.getByText('Corpo'));
    expect(onOpenChange).not.toHaveBeenCalled();

    // O scrim é só visual (sem papel nem nome): o teste o acha pelo atributo.
    await user.click(document.querySelector('[data-scrim]')!);
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('o foco volta ao botão que abriu', async () => {
    const user = await openModal();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ver Lyra' })).toHaveFocus());
  });

  it('focusOnClose troca o destino do foco', async () => {
    const card = document.createElement('button');
    document.body.append(card);
    const user = await openModal({ focusOnClose: () => card });

    await user.keyboard('{Escape}');

    await waitFor(() => expect(card).toHaveFocus());
    card.remove();
  });

  it('o corpo é um grupo focável, com o anel de foco para dentro', () => {
    renderOpen();

    const body = screen.getByRole('group', { name: 'Detalhes do ambiente' });
    expect(body).toHaveAttribute('tabindex', '0');
    expect(body).toHaveClass('focus-visible:-outline-offset-2');
    expect(body).toHaveTextContent('Corpo');
  });

  it('corpo de formulário não é parada do Tab', () => {
    renderOpen({ form: true });

    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it('o rodapé fica fora do corpo que rola', () => {
    renderOpen({ footer: <button type="button">Salvar</button> });

    const body = screen.getByRole('group', { name: 'Detalhes do ambiente' });
    expect(body).not.toContainElement(screen.getByRole('button', { name: 'Salvar' }));
  });

  it('rodapé escondido continua montado, só para o leitor de tela', () => {
    renderOpen({ footer: <p role="status">Ambiente salvo.</p>, footerHidden: true });

    expect(screen.getByRole('status').parentElement).toHaveClass('sr-only');
  });

  it('closeRef aponta para o botão de fechar', () => {
    const closeRef = createRef<HTMLButtonElement>();
    renderOpen({ closeRef });

    expect(closeRef.current).toBe(close());
  });

  it('Tab fica preso dentro', async () => {
    const user = await openModal();
    await waitFor(() => expect(close()).toHaveFocus());

    // O corpo é uma parada do Tab, para rolar pelo teclado.
    await user.tab();
    expect(screen.getByRole('group', { name: 'Detalhes do ambiente' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: 'AC-1234' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Copiar' })).toHaveFocus();
    await user.tab();
    expect(close()).toHaveFocus();
  });

  it('entra a partir de invisível', async () => {
    render(<Unmounting />);

    // A animação já pode ter andado um quadro quando o teste lê.
    expect(Number(screen.getByRole('dialog').style.opacity)).toBeLessThan(0.5);
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveStyle({ opacity: '1' }));
  });

  it('desmontado dentro de um AnimatePresence, sai antes de sumir, sem receber ponteiro', async () => {
    const user = userEvent.setup();
    render(<Unmounting />);
    const dialog = screen.getByRole('dialog');
    const scrim = document.querySelector('[data-scrim]');
    await waitFor(() => expect(dialog).toHaveStyle({ opacity: '1' }));

    await user.click(close());

    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveStyle({ pointerEvents: 'none' });
    expect(scrim).toHaveStyle({ pointerEvents: 'none' });
    // Quem barra o teclado nos botões de dentro é o `inert`, posto pelo `motion`.
    expect(dialog).toHaveAttribute('inert');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it('com movimento reduzido nasce visível e some na hora', async () => {
    setReducedMotion(true);
    const user = userEvent.setup();
    render(<Unmounting />);

    expect(screen.getByRole('dialog').style.opacity).toBe('');
    await user.click(close());

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
