// Confere a montagem de produção de dentro da rede dela (compose.conferir.yml), pelos mesmos
// endereços que o navegador e a API usam. Uma linha OK/FALHOU por item. Sem dependências.
import { createPrivateKey, generateKeyPairSync, randomUUID, sign } from 'node:crypto';

const { DOMINIO, SUPABASE_SECRET_KEY, GOTRUE_JWT_KEYS } = process.env;
const EMISSOR = `https://auth.${DOMINIO}/auth/v1`;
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
