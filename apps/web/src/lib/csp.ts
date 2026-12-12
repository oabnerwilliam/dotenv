// A CSP do app publicado só aceita estilos com o nonce da carga. Este módulo tem de ser o primeiro
// importado pelo `main.tsx`: o Zod decide se compila validadores quando o primeiro schema nasce.
import { setNonce } from 'get-nonce';
import { z } from 'zod';

/** O nonce que o servidor pôs na página; em desenvolvimento não há. */
export function readCspNonce(): string | undefined {
  const content = document.querySelector<HTMLMetaElement>('meta[name="csp-nonce"]')?.content;
  // `{{…}}` é o marcador que só o Caddy preenche.
  return content && !content.startsWith('{{') ? content : undefined;
}

export const cspNonce = readCspNonce();
// Os modais e menus do Radix leem daqui o nonce dos estilos que criam.
if (cspNonce) setNonce(cspNonce);
// A compilação usa `new Function`, que a CSP barra e registra como violação.
z.config({ jitless: true });
