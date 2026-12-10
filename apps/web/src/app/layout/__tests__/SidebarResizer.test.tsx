import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SidebarResizer } from '../SidebarResizer';

function setup(width = 244, max = 360) {
  const handlers = { onChange: vi.fn(), onCommit: vi.fn(), onReset: vi.fn() };
  const user = userEvent.setup();
  render(<SidebarResizer width={width} max={max} {...handlers} />);
  const separator = screen.getByRole('separator', { name: 'Largura do menu lateral' });
  return { ...handlers, user, separator };
}

describe('SidebarResizer', () => {
  it('expõe separador com nome e valores', () => {
    const { separator } = setup();

    expect(separator).toHaveAttribute('aria-orientation', 'vertical');
    expect(separator).toHaveAttribute('aria-valuenow', '244');
    expect(separator).toHaveAttribute('aria-valuemin', '244');
    expect(separator).toHaveAttribute('aria-valuemax', '360');
    expect(separator).toHaveAttribute('aria-valuetext', '244 pixels');
  });

  it('atalhos com modificador ficam com o navegador', async () => {
    const { user, separator, onChange } = setup(260);
    separator.focus();

    await user.keyboard('{Alt>}{ArrowLeft}{/Alt}{Control>}{ArrowRight}{/Control}');

    expect(onChange).not.toHaveBeenCalled();
  });

  it('seta direita aumenta 16 e a esquerda diminui', async () => {
    const { user, separator, onChange, onCommit } = setup(260);
    separator.focus();

    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith(276);
    expect(onCommit).toHaveBeenLastCalledWith(276);

    await user.keyboard('{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith(244);
    expect(onCommit).toHaveBeenLastCalledWith(244);
  });

  it('Shift+seta move 64', async () => {
    const { user, separator, onChange } = setup(260);
    separator.focus();

    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');

    expect(onChange).toHaveBeenLastCalledWith(324);
  });

  it('não passa dos limites', async () => {
    const { user, separator, onChange } = setup(244);
    separator.focus();

    await user.keyboard('{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith(244);
    await user.keyboard('{End}');
    expect(onChange).toHaveBeenLastCalledWith(360);
    await user.keyboard('{Home}');
    expect(onChange).toHaveBeenLastCalledWith(244);
  });

  it('o máximo da janela vale no lugar do 360', async () => {
    const { user, separator, onChange } = setup(300, 320);
    separator.focus();

    await user.keyboard('{End}');

    expect(onChange).toHaveBeenLastCalledWith(320);
  });

  it('duplo clique restaura o padrão', async () => {
    const { user, separator, onReset } = setup(300);

    await user.dblClick(separator);

    expect(onReset).toHaveBeenCalled();
  });

  it('é focável por Tab', async () => {
    const { user, separator } = setup();

    await user.tab();

    expect(separator).toHaveFocus();
  });

  describe('arraste', () => {
    const pointer = { pointerId: 1, button: 0 };

    // O jsdom não tem `PointerEvent`, e o `fireEvent` cairia num `Event` sem `button` nem
    // `clientX`: o evento sai de um `MouseEvent`, com o `pointerId` acrescentado.
    function firePointer(
      target: Element,
      type: string,
      { pointerId, ...init }: { pointerId: number; button?: number; clientX?: number },
    ) {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
      Object.defineProperty(event, 'pointerId', { value: pointerId });
      fireEvent(target, event);
    }
    const pointerDown = (t: Element, i: Parameters<typeof firePointer>[2]) =>
      firePointer(t, 'pointerdown', i);
    const pointerMove = (t: Element, i: Parameters<typeof firePointer>[2]) =>
      firePointer(t, 'pointermove', i);
    const pointerUp = (t: Element, i: Parameters<typeof firePointer>[2]) =>
      firePointer(t, 'pointerup', i);
    const pointerCancel = (t: Element, i: Parameters<typeof firePointer>[2]) =>
      firePointer(t, 'pointercancel', i);

    it('segue o ponteiro, limita e grava ao soltar', () => {
      const { separator, onChange, onCommit } = setup();

      pointerDown(separator, { ...pointer, clientX: 244 });
      pointerMove(separator, { ...pointer, clientX: 300 });
      expect(onChange).toHaveBeenLastCalledWith(300);
      expect(onCommit).not.toHaveBeenCalled();

      pointerMove(separator, { ...pointer, clientX: 900 });
      expect(onChange).toHaveBeenLastCalledWith(360);

      pointerUp(separator, { ...pointer, clientX: 900 });
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit).toHaveBeenCalledWith(360);

      // Solto: mover não faz mais nada.
      onChange.mockClear();
      pointerMove(separator, { ...pointer, clientX: 280 });
      expect(onChange).not.toHaveBeenCalled();
    });

    it('um clique sem mover não grava', () => {
      const { separator, onCommit } = setup(320, 320);

      pointerDown(separator, { ...pointer, clientX: 320 });
      pointerUp(separator, { ...pointer, clientX: 320 });

      expect(onCommit).not.toHaveBeenCalled();
      expect(document.body.style.cursor).toBe('');
    });

    it('só o botão principal arrasta', () => {
      const { separator, onChange } = setup();

      pointerDown(separator, { pointerId: 1, button: 2, clientX: 244 });
      pointerMove(separator, { ...pointer, clientX: 300 });

      expect(onChange).not.toHaveBeenCalled();
    });

    it('pointercancel termina como soltar, sem repetir a gravação', () => {
      const { separator, onCommit } = setup();

      pointerDown(separator, { ...pointer, clientX: 244 });
      pointerMove(separator, { ...pointer, clientX: 300 });
      pointerCancel(separator, pointer);
      pointerUp(separator, pointer);

      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit).toHaveBeenCalledWith(300);
    });

    it('não deixa o cursor nem a seleção presos', () => {
      const { separator } = setup();
      const body = document.body.style;

      pointerDown(separator, { ...pointer, clientX: 244 });
      expect([body.userSelect, body.cursor]).toEqual(['none', 'col-resize']);
      pointerUp(separator, pointer);
      expect([body.userSelect, body.cursor]).toEqual(['', '']);

      pointerDown(separator, { ...pointer, clientX: 244 });
      pointerCancel(separator, pointer);
      expect([body.userSelect, body.cursor]).toEqual(['', '']);
    });

    it('desmontar no meio do arraste devolve o cursor e a seleção', () => {
      const handlers = { onChange: vi.fn(), onCommit: vi.fn(), onReset: vi.fn() };
      const { unmount } = render(<SidebarResizer width={244} max={360} {...handlers} />);
      const separator = screen.getAllByRole('separator')[0]!;

      pointerDown(separator, { ...pointer, clientX: 244 });
      expect(document.body.style.cursor).toBe('col-resize');
      unmount();

      expect([document.body.style.userSelect, document.body.style.cursor]).toEqual(['', '']);
    });
  });
});
