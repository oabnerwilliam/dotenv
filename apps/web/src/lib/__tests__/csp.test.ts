import { getNonce, setNonce } from 'get-nonce';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { readCspNonce } from '../csp';

function addMeta(content: string) {
  const meta = document.createElement('meta');
  meta.name = 'csp-nonce';
  meta.content = content;
  document.head.append(meta);
}

afterEach(() => {
  document.querySelector('meta[name="csp-nonce"]')?.remove();
  setNonce('');
  z.config({ jitless: false });
  vi.resetModules();
});

describe('nonce da CSP', () => {
  it('é o que o servidor pôs na página', () => {
    addMeta('4f6a1c2e-0b1d-4a57-9a43-2f1f0f7c9b10');

    expect(readCspNonce()).toBe('4f6a1c2e-0b1d-4a57-9a43-2f1f0f7c9b10');
  });

  // Em desenvolvimento ninguém preenche o marcador.
  it.each(['{{placeholder "http.request.uuid"}}', ''])(
    'não existe com o conteúdo %j',
    (content) => {
      addMeta(content);

      expect(readCspNonce()).toBeUndefined();
    },
  );

  it('não existe sem a marcação', () => {
    expect(readCspNonce()).toBeUndefined();
  });

  // O Radix cria `<style>` nos modais e menus, e o Zod testaria `new Function`.
  it('ao carregar, entrega o nonce aos estilos do Radix e desliga a compilação do Zod', async () => {
    addMeta('nonce-da-pagina');

    await import('../csp');

    expect(getNonce()).toBe('nonce-da-pagina');
    expect(z.config().jitless).toBe(true);
  });
});
