// Confere a montagem de produção de dentro da rede dela (compose.conferir.yml), pelos mesmos
// endereços que o navegador e a API usam. Uma linha OK/FALHOU por item. Sem dependências.
import { createPrivateKey, generateKeyPairSync, randomInt, randomUUID, sign } from 'node:crypto';
import { request } from 'node:https';

const { DOMINIO, SUPABASE_SECRET_KEY, GOTRUE_JWT_KEYS } = process.env;
const FRONT = `https://${DOMINIO}`;
const API = `https://api.${DOMINIO}`;
const EMISSOR = `https://auth.${DOMINIO}/auth/v1`;
const OUTRO_SITE = 'https://outro.example';
/** O padrão do Caddy quando o `.env` não define `HSTS_SEGUNDOS`. */
const HSTS = 'max-age=31536000';
/** O login pela porta interna do Caddy: é por aqui que a API chega. */
const AUTH_INTERNO = 'http://caddy:8000/auth/v1';
const API_INTERNA = 'http://api:3333';

const [jwk] = JSON.parse(GOTRUE_JWT_KEYS);

function exigir(condicao, motivo) {
  if (!condicao) throw new Error(motivo);
}

const pedir = (url, opcoes) =>
  fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10000), ...opcoes });

const portador = (token) => ({ Authorization: `Bearer ${token}` });

// O GoTrue manda o código em `error_code` ou em `code`, conforme a versão da API pedida.
async function codigoDoErro(resposta) {
  const corpo = await resposta.json();
  return corpo.error_code ?? corpo.code;
}

function assinar(claims, chave) {
  const parte = (valor) => Buffer.from(JSON.stringify(valor)).toString('base64url');
  const assinado = `${parte({ alg: 'ES256', kid: jwk.kid, typ: 'JWT' })}.${parte(claims)}`;
  const assinatura = sign('sha256', Buffer.from(assinado), { key: chave, dsaEncoding: 'ieee-p1363' });
  return `${assinado}.${assinatura.toString('base64url')}`;
}

/** Uma sessão como a que o GoTrue emitiria para quem entrou com o Google. */
function sessaoDe(conta, chave = createPrivateKey({ key: jwk, format: 'jwk' })) {
  const agora = Math.floor(Date.now() / 1000);
  const claims = {
    sub: conta.id,
    email: conta.email,
    iss: EMISSOR,
    aud: 'authenticated',
    role: 'authenticated',
    app_metadata: { provider: 'google' },
    user_metadata: {},
    iat: agora,
    exp: agora + 60,
  };
  return assinar(claims, chave);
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

const ITENS = {
  async 'API com o banco de pé'() {
    const resposta = await pedir(`${API_INTERNA}/health`);
    exigir(resposta.status === 200, `status ${resposta.status}`);
    const { database } = await resposta.json();
    exigir(database === 'up', `banco ${database}`);
  },

  // A API aceitando um token prova as quatro pontas sem o Google: chaves públicas pela porta
  // interna, emissor público, audiência e a Admin API com a chave de serviço.
  async 'Cadeia do login'() {
    const criada = await pedir(`${AUTH_INTERNO}/admin/users`, {
      method: 'POST',
      headers: { ...portador(SUPABASE_SECRET_KEY), 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `conferencia-${randomUUID()}@acme.example`, email_confirm: true }),
    });
    exigir(criada.status === 200, `criar a conta: status ${criada.status}`);
    const conta = await criada.json();

    try {
      const eu = (token) => pedir(`${API_INTERNA}/me`, { headers: portador(token) });
      const resposta = await eu(sessaoDe(conta));
      exigir(resposta.status === 200, `/me: status ${resposta.status}`);
      // Sem identidade do Google, a API não confia no e-mail: e não grava nada.
      const { state } = await resposta.json();
      exigir(state === 'not_invited', `/me: ${state}`);

      const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
      const falsa = await eu(sessaoDe(conta, privateKey));
      exigir(falsa.status === 401, `token de outra chave: status ${falsa.status}`);
    } finally {
      await pedir(`${AUTH_INTERNO}/admin/users/${conta.id}`, {
        method: 'DELETE',
        headers: portador(SUPABASE_SECRET_KEY),
      });
    }
  },

  // A API só trata uma conta como apagada com este código (ADR 0004): uma versão nova do GoTrue que
  // o mude não pode passar.
  async 'Conta inexistente'() {
    const resposta = await pedir(`${AUTH_INTERNO}/admin/users/${randomUUID()}`, {
      headers: portador(SUPABASE_SECRET_KEY),
    });
    exigir(resposta.status === 404, `status ${resposta.status}`);
    const codigo = await codigoDoErro(resposta);
    exigir(codigo === 'user_not_found', `código ${codigo}`);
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
      exigir(csp.includes(`connect-src 'self' ${API} https://auth.${DOMINIO}`), `CSP: ${csp}`);
      nonces.push(/'nonce-([^']+)'/.exec(csp)?.[1]);
    }
    exigir(nonces[0] && nonces[0] !== nonces[1], 'o nonce não muda a cada carga');
  },

  async 'Http vai para https'() {
    for (const host of [DOMINIO, `api.${DOMINIO}`, `auth.${DOMINIO}`]) {
      const resposta = await pedir(`http://${host}/x`);
      const destino = resposta.headers.get('location');
      exigir(resposta.status === 308 && destino === `https://${host}/x`, `${host}: ${destino}`);
    }
  },

  async 'API pública, liberada só para o front'() {
    const nossa = await pedir(`${API}/health`, { headers: { Origin: FRONT } });
    exigir(nossa.status === 200, `status ${nossa.status}`);
    exigirHsts(nossa);
    exigir(nossa.headers.get('access-control-allow-origin') === FRONT, 'o front não está liberado');
    const outra = await preflight(`${API}/me`, OUTRO_SITE);
    const liberada = outra.headers.get('access-control-allow-origin');
    exigir(liberada !== OUTRO_SITE && liberada !== '*', `liberou ${liberada}`);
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
    const abertos = [];
    for (const caminho of caminhos) {
      // Com a chave certa: o que barra é o Caddy, não o GoTrue.
      const status = await statusCru(`auth.${DOMINIO}`, caminho, portador(SUPABASE_SECRET_KEY));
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
      const cabecalhos = (resposta.headers.get('access-control-allow-headers') ?? '').toLowerCase();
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
    const fora = await volta(`${OUTRO_SITE}/auth/callback`);
    exigir(fora.origin === FRONT, `fora da lista foi para ${fora.origin}`);
  },

  // Por último: esgota a cota de quem está conferindo.
  async 'Limite por IP no login'() {
    const inventado = () => `203.0.113.${randomInt(1, 255)}`;
    for (let i = 0; i < 100; i++) {
      const resposta = await pedir(`${EMISSOR}/token?grant_type=refresh_token`, {
        method: 'POST',
        // Cabeçalhos forjados: cada pedido fingindo vir de um lugar diferente.
        headers: {
          'Content-Type': 'application/json',
          'X-Real-IP': inventado(),
          'X-Forwarded-For': inventado(),
        },
        body: JSON.stringify({ refresh_token: 'x' }),
      });
      if (resposta.status === 429) return;
    }
    throw new Error('100 pedidos seguidos sem 429');
  },
};

console.log(`Conferindo ${DOMINIO}`);
for (const [nome, item] of Object.entries(ITENS)) {
  try {
    await item();
    console.log(`OK      ${nome}`);
  } catch (erro) {
    process.exitCode = 1;
    console.log(`FALHOU  ${nome}: ${erro.cause?.code ?? erro.message}`);
  }
}
