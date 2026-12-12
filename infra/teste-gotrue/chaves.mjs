// Gera os segredos do teste do GoTrue e grava em `.env`, ao lado deste arquivo (fora do git).
// Uso: node infra/teste-gotrue/chaves.mjs
import { generateKeyPairSync, randomBytes, randomUUID, sign } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const UM_DIA = 86400;

const base64url = (valor) => Buffer.from(JSON.stringify(valor)).toString('base64url');
const senha = () => randomBytes(32).toString('hex');

export function gerarSegredos({ agora = Date.now(), validadeDias = 365 } = {}) {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const kid = randomUUID();
  // ES256: a chave privada assina e só o GoTrue a tem; a pública é a que a API baixa (JWKS).
  const jwk = {
    ...privateKey.export({ format: 'jwk' }),
    kid,
    alg: 'ES256',
    use: 'sig',
    key_ops: ['sign', 'verify'],
  };

  // A "chave secreta" do Supabase vira um token nosso com o papel de administrador.
  const iat = Math.floor(agora / 1000);
  const cabecalho = base64url({ alg: 'ES256', kid, typ: 'JWT' });
  const claims = base64url({
    role: 'service_role',
    iss: 'teste-gotrue',
    iat,
    exp: iat + validadeDias * UM_DIA,
  });
  const assinado = `${cabecalho}.${claims}`;
  // `ieee-p1363` é o formato de assinatura do JWT; o padrão do Node (DER) seria recusado.
  const assinatura = sign('sha256', Buffer.from(assinado), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  }).toString('base64url');

  return {
    GOTRUE_JWT_KEYS: JSON.stringify([jwk]),
    GOTRUE_JWT_SECRET: senha(),
    SERVICE_ROLE_KEY: `${assinado}.${assinatura}`,
    POSTGRES_PASSWORD: senha(),
    AUTH_DB_PASSWORD: senha(),
  };
}

/** Recusa sobrescrever: trocar as chaves derruba as sessões e a senha do banco já criado. */
export function escreverEnv(caminho) {
  const linhas = Object.entries(gerarSegredos()).map(([nome, valor]) => `${nome}='${valor}'`);
  try {
    writeFileSync(caminho, `${linhas.join('\n')}\n`, { flag: 'wx', mode: 0o600 });
  } catch (erro) {
    if (erro.code !== 'EEXIST') throw erro;
    throw new Error(`${caminho} já existe. Apague-o (e o volume do banco) para gerar de novo.`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const caminho = fileURLToPath(new URL('.env', import.meta.url));
  try {
    escreverEnv(caminho);
    console.log(`Segredos gravados em ${caminho}`);
  } catch (erro) {
    console.error(erro.message);
    process.exitCode = 1;
  }
}
