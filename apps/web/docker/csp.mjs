// Gera, no build da imagem, o trecho do Caddyfile com a Content-Security-Policy do front.
// Os endereços são os mesmos `VITE_*` que entram no JavaScript: uma fonte só.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Na CSP, um endereço com caminho liberaria só aquele caminho: fica a origem.
function originOf(name, value) {
  const url = URL.canParse(value ?? '') ? new URL(value) : null;
  if (!url || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error(`${name} precisa ser um endereço http(s).`);
  }
  return url.origin;
}

// O mesmo padrão de `src/lib/env.ts`.
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

export function buildCsp({ apiUrl, supabaseUrl }) {
  const api = originOf('VITE_API_URL', apiUrl);
  const auth = originOf('VITE_SUPABASE_URL', supabaseUrl);
  return [
    "default-src 'self'",
    // Os modais, menus e o seletor (Radix) criam `<style>` na hora: só os que trazem o nonce
    // desta carga da página valem. Quem troca o marcador por um valor novo é o Caddy.
    "style-src 'self' 'nonce-{http.request.uuid}'",
    // O avatar vem da conta do Google.
    "img-src 'self' https://*.googleusercontent.com",
    `connect-src 'self' ${api} ${auth}`,
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join('; ');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    // Sem a chave o app só quebraria no navegador: o build para aqui.
    if (!process.env.VITE_SUPABASE_PUBLISHABLE_KEY) {
      throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY precisa ser informada.');
    }
    // As páginas públicas mostram o contato: sem ele, a política não diz quem responde.
    if (!process.env.VITE_CONTATO_NOME?.trim()) {
      throw new Error('VITE_CONTATO_NOME precisa ser informada.');
    }
    if (!EMAIL.test(process.env.VITE_CONTATO_EMAIL ?? '')) {
      throw new Error('VITE_CONTATO_EMAIL precisa ser um e-mail.');
    }
    const policy = buildCsp({
      apiUrl: process.env.VITE_API_URL,
      supabaseUrl: process.env.VITE_SUPABASE_URL,
    });
    writeFileSync(process.argv[2], `header Content-Security-Policy "${policy}"\n`);
  } catch (error) {
    console.error(`csp: ${error.message}`);
    process.exit(1);
  }
}
