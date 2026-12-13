// Confere o app publicado pelo que se vê de fora: https, cabeçalhos, CORS, login e portas.
// Uso: node infra/producao/conferir-publico.mjs seudominio.example
// Rode de fora da VPS: de dentro dela, a conferência das portas não prova nada.
// O `conferir.mjs` (CI) usa os mesmos itens de dentro da rede da montagem. Sem dependências.
import { randomUUID } from 'node:crypto';
import { lookup, Resolver } from 'node:dns/promises';
import { request } from 'node:https';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';

const USO = 'Uso: node infra/producao/conferir-publico.mjs seudominio.example';
const OUTRO_SITE = 'https://outro.example';
/** O padrão do Caddy quando o `.env` não define `HSTS_SEGUNDOS`. */
const HSTS = 'max-age=31536000';
/** Docker, API, login, banco, porta interna do Caddy e front: nenhuma pode atender de fora. */
const PORTAS_FECHADAS = [2375, 3333, 5432, 8000, 8080, 9999];

export function exigir(condicao, motivo) {
  if (!condicao) throw new Error(motivo);
}

export const pedir = (url, opcoes) =>
  fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10000), ...opcoes });

export const portador = (token) => ({ Authorization: `Bearer ${token}` });

// O GoTrue manda o código em `error_code` ou em `code`, conforme a versão da API pedida.
export async function codigoDoErro(resposta) {
  // Um serviço fora do ar responde 502 sem corpo: quem diz o que houve é o status.
  const corpo = await resposta.json().catch(() => ({}));
  return corpo.error_code ?? corpo.code;
}

export function normalizarDominio(texto = '') {
  const dominio = texto
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '');
  exigir(/^([a-z0-9-]+\.)+[a-z0-9-]+$/.test(dominio), USO);
  return dominio;
}

const REDE_LOCAL =
  /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|::1$|f[cd]|fe80:)/i;

export const enderecoPublico = (ip) => !REDE_LOCAL.test(ip);

/** Pelo mesmo caminho do navegador: o arquivo `hosts` vale. */
export async function exigirEnderecoPublico(nome, procurar = lookup) {
  const enderecos = await procurar(nome, { all: true }).catch((erro) => {
    throw new Error(`${nome}: ${erro.code ?? erro.message}`);
  });
  for (const { address } of enderecos) {
    exigir(
      enderecoPublico(address),
      `${nome} aponta para ${address}; confira o arquivo hosts deste computador`,
    );
  }
}

// Públicos, e não o do roteador: ele pode responder que não há IPv6 enquanto o resto do mundo o recebe.
const DNS_PUBLICOS = ['1.1.1.1', '8.8.8.8'].map((servidor) => {
  const resolvedor = new Resolver({ timeout: 5000, tries: 2 });
  resolvedor.setServers([servidor]);
  return (nome) => resolvedor.resolve6(nome);
});

/**
 * A rede do Docker não usa IPv6: quem chegasse por ele apareceria com o IP do Docker, e todos
 * dividiriam o mesmo limite de requisições. Pergunta ao DNS, sem passar pelo `hosts`.
 */
export async function exigirSemIpv6(nome, servidores = DNS_PUBLICOS) {
  for (const procurar of servidores) {
    const enderecos = await procurar(nome).catch((erro) => {
      // Sem registro. Qualquer outra falha não prova nada.
      exigir(erro.code === 'ENODATA' || erro.code === 'ENOTFOUND', `${nome}: ${erro.code}`);
      return [];
    });
    exigir(
      enderecos.length === 0,
      `${nome} tem IPv6 (${enderecos.join(', ')}): apague o registro AAAA`,
    );
  }
}

/** Recusada e sem resposta valem o mesmo: ninguém consegue conectar. */
export function portaAberta(host, porta, prazoMs = 5000) {
  return new Promise((resolve) => {
    const soquete = connect({ host, port: porta });
    const fim = (aberta) => {
      soquete.destroy();
      resolve(aberta);
    };
    soquete.setTimeout(prazoMs, () => fim(false));
    soquete.on('connect', () => fim(true));
    soquete.on('error', () => fim(false));
  });
}

// O `fetch` embrulha o erro de rede em `cause`; o prazo estourado só tem um código numérico.
function motivo(erro) {
  if (erro.name === 'TimeoutError') return 'sem resposta';
  return erro.cause?.code ?? (typeof erro.code === 'string' ? erro.code : erro.message);
}

/** Uma linha OK ou FALHOU por item. Devolve se todos passaram. */
export async function rodar(itens, escrever = console.log) {
  let passou = true;
  for (const [nome, item] of Object.entries(itens)) {
    try {
      await item();
      escrever(`OK      ${nome}`);
    } catch (erro) {
      passou = false;
      escrever(`FALHOU  ${nome}: ${motivo(erro)}`);
    }
  }
  return passou;
}

/** Pede o caminho exatamente como escrito: o `fetch` normalizaria `..` e barras antes de enviar. */
function statusCru(host, path, headers) {
  return new Promise((resolve, reject) => {
    const pedido = request({ host, path, headers, timeout: 10000 }, (resposta) => {
      resposta.resume();
      resolve(resposta.statusCode);
    });
    pedido.on('timeout', () => pedido.destroy(new Error('sem resposta')));
    pedido.on('error', reject);
    pedido.end();
  });
}

function exigirHsts(resposta) {
  // Um valor só: o que o serviço mandar não pode somar ao da borda.
  const valor = resposta.headers.get('strict-transport-security');
  exigir(valor === HSTS, `HSTS: ${valor}`);
}

const preflight = (url, origem) =>
  pedir(url, {
    method: 'OPTIONS',
    headers: {
      Origin: origem,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers':
        'apikey,authorization,content-type,x-client-info,x-supabase-api-version',
    },
  });

/**
 * O que vale para qualquer pessoa na internet. Com a chave de serviço (só o CI a passa), a
 * administração do login é conferida também com a credencial certa.
 */
export function itensPublicos({ dominio, chaveDeServico }) {
  const FRONT = `https://${dominio}`;
  const API = `https://api.${dominio}`;
  const EMISSOR = `https://auth.${dominio}/auth/v1`;

  return {
    async 'Front em https, com a CSP e o cache da imagem'() {
      const nonces = [];
      // A raiz e um link direto.
      for (const caminho of ['/', '/projetos/acme']) {
        const resposta = await pedir(`${FRONT}${caminho}`);
        exigir(resposta.status === 200, `${caminho}: status ${resposta.status}`);
        exigirHsts(resposta);
        const cache = resposta.headers.get('cache-control');
        exigir(cache === 'no-store', `cache: ${cache}`);
        const csp = resposta.headers.get('content-security-policy') ?? '';
        exigir(csp.includes(`connect-src 'self' ${API} https://auth.${dominio}`), `CSP: ${csp}`);
        nonces.push(/'nonce-([^']+)'/.exec(csp)?.[1]);
      }
      exigir(nonces[0] && nonces[0] !== nonces[1], 'o nonce não muda a cada carga');
    },

    async 'Http vai para https'() {
      for (const host of [dominio, `api.${dominio}`, `auth.${dominio}`]) {
        const resposta = await pedir(`http://${host}/x`);
        const destino = resposta.headers.get('location');
        exigir(resposta.status === 308 && destino === `https://${host}/x`, `${host}: ${destino}`);
      }
    },

    async 'O www vai para o domínio'() {
      const resposta = await pedir(`https://www.${dominio}/projetos/acme?aba=1`);
      const destino = resposta.headers.get('location');
      exigir(
        resposta.status === 308 && destino === `${FRONT}/projetos/acme?aba=1`,
        `status ${resposta.status}, ${destino}`,
      );
      exigirHsts(resposta);
    },

    async 'API pública, liberada só para o front'() {
      const nossa = await pedir(`${API}/health`, { headers: { Origin: FRONT } });
      exigir(nossa.status === 200, `status ${nossa.status}`);
      exigirHsts(nossa);
      exigir(
        nossa.headers.get('access-control-allow-origin') === FRONT,
        'o front não está liberado',
      );
      const outra = await preflight(`${API}/me`, OUTRO_SITE);
      const liberada = outra.headers.get('access-control-allow-origin');
      exigir(liberada !== OUTRO_SITE && liberada !== '*', `liberou ${liberada}`);
    },

    async 'API exige sessão'() {
      const resposta = await pedir(`${API}/me`);
      exigir(resposta.status === 401, `status ${resposta.status}`);
    },

    async 'Login público'() {
      const chaves = await pedir(`${EMISSOR}/.well-known/jwks.json`);
      exigir(chaves.status === 200, `chaves: status ${chaves.status}`);
      exigirHsts(chaves);
      const { keys } = await chaves.json();
      exigir(keys.length === 1 && keys[0].alg === 'ES256', 'chaves inesperadas');
      exigir(!('d' in keys[0]), 'a parte privada vazou');

      const { external, disable_signup } = await (await pedir(`${EMISSOR}/settings`)).json();
      exigir(external.google, 'Google desligado');
      exigir(!external.email && !external.phone, 'e-mail ou telefone ligado');
      // Desligado, o convidado não conseguiria criar a conta no primeiro login.
      exigir(!disable_signup, 'cadastro desligado');
    },

    async 'Sem cadastro com senha'() {
      const resposta = await pedir(`${EMISSOR}/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ninguem@acme.example', password: randomUUID() }),
      });
      // O código diz por que recusou: um 404 ou um 429 não provam que a entrada está desligada.
      const codigo = await codigoDoErro(resposta);
      exigir(codigo === 'email_provider_disabled', `status ${resposta.status}, código ${codigo}`);
    },

    async 'Administração do login fechada ao público'() {
      const caminhos = [
        '/auth/v1/admin/users',
        '/auth/v1/admin',
        '/auth/v1/Admin/users',
        '/AUTH/V1/admin/users',
        '/auth/v1/%61dmin/users',
        '/auth/v1//admin/users',
        '/auth//v1/admin/users',
        '/auth/v1/%2Fadmin/users',
        '/auth/v1%2Fadmin/users',
        '/auth/v1/./admin/users',
        '/auth/v1/x/../admin/users',
        '/auth/v1/x/%2e%2e/admin/users',
        '/admin/users',
        // O convite também exige a chave de serviço, mas não fica sob `/admin`.
        '/auth/v1/invite',
        '/auth/v1/Invite',
        '/auth/v1//invite',
        '/auth/v1/%69nvite',
      ];
      const cabecalhos = chaveDeServico ? portador(chaveDeServico) : {};
      const abertos = [];
      for (const caminho of caminhos) {
        // O GoTrue responderia 401 sem a chave: o 404 é o Caddy barrando.
        const status = await statusCru(`auth.${dominio}`, caminho, cabecalhos);
        if (status !== 404) abertos.push(`${caminho} → ${status}`);
      }
      exigir(abertos.length === 0, abertos.join(', '));
    },

    async 'CORS do login só para o front'() {
      for (const origem of [FRONT, OUTRO_SITE]) {
        const resposta = await preflight(`${EMISSOR}/token`, origem);
        exigir(resposta.ok, `status ${resposta.status}`);
        const liberada = resposta.headers.get('access-control-allow-origin');
        exigir(liberada === FRONT, `de ${origem}, liberou ${liberada}`);
        const cabecalhos = (
          resposta.headers.get('access-control-allow-headers') ?? ''
        ).toLowerCase();
        // Os que o `supabase-js` envia além dos comuns.
        for (const nome of ['apikey', 'x-supabase-api-version']) {
          exigir(cabecalhos.includes(nome), `cabeçalhos: ${cabecalhos}`);
        }
      }
    },

    async 'Ida ao Google'() {
      const consulta = new URLSearchParams({
        provider: 'google',
        redirect_to: `${FRONT}/auth/callback`,
        code_challenge: 'x'.repeat(43),
        code_challenge_method: 's256',
      });
      const resposta = await pedir(`${EMISSOR}/authorize?${consulta}`);
      exigir(resposta.status === 302, `status ${resposta.status}`);
      const destino = new URL(resposta.headers.get('location'));
      exigir(destino.host === 'accounts.google.com', `vai para ${destino.host}`);
      const volta = destino.searchParams.get('redirect_uri');
      exigir(volta === `${EMISSOR}/callback`, `redirect_uri ${volta}`);
    },

    // Um link inválido volta na hora para o destino pedido, se ele estiver na lista.
    async 'O login só devolve a pessoa ao front'() {
      const volta = async (destino) => {
        const consulta = new URLSearchParams({ type: 'signup', token: 'x', redirect_to: destino });
        const resposta = await pedir(`${EMISSOR}/verify?${consulta}`);
        const local = resposta.headers.get('location');
        exigir(local, `sem redirecionamento: status ${resposta.status}`);
        return new URL(local);
      };
      const permitido = await volta(`${FRONT}/auth/callback`);
      exigir(permitido.href.startsWith(`${FRONT}/auth/callback`), `foi para ${permitido.origin}`);
      // Outro site, um subdomínio qualquer e um dos nossos.
      for (const destino of [OUTRO_SITE, `https://outro.${dominio}`, API]) {
        const fora = await volta(`${destino}/auth/callback`);
        exigir(fora.origin === FRONT, `${destino} foi aceito`);
      }
    },
  };
}

/** Só pela linha de comando: dentro da rede da montagem os endereços são privados. */
async function conferirDeFora(texto) {
  const dominio = normalizarDominio(texto);
  console.log(`Conferindo ${dominio}`);

  const nomes = [dominio, `www.${dominio}`, `api.${dominio}`, `auth.${dominio}`];
  const enderecos = await rodar({
    async 'O domínio aponta para o servidor'() {
      for (const nome of nomes) {
        await exigirEnderecoPublico(nome);
      }
    },
  });
  // Sem o DNS certo, todo o resto falharia pelo mesmo motivo.
  if (!enderecos) return false;

  return rodar({
    async 'Sem IPv6 (AAAA) no DNS'() {
      for (const nome of nomes) await exigirSemIpv6(nome);
    },
    ...itensPublicos({ dominio }),
    async 'Portas internas fechadas'() {
      const abertas = await Promise.all(
        PORTAS_FECHADAS.map(async (porta) => ((await portaAberta(dominio, porta)) ? porta : null)),
      );
      const lista = abertas.filter(Boolean);
      exigir(lista.length === 0, `abertas: ${lista.join(', ')}`);
    },
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    if (!(await conferirDeFora(process.argv[2]))) process.exitCode = 1;
  } catch (erro) {
    process.exitCode = 1;
    console.error(erro.message);
  }
}
