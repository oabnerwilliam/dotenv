// Antes de o Build enviar imagens: cada pacote do GHCR tem de existir e não abrir sem login (ADR 0011).
// A imagem do front leva o domínio, um pacote criado pelo workflow pode nascer público (o repositório
// é público) e pacote público não volta a ser privado. Uso: GHCR_USUARIO=... GHCR_TOKEN=... node ...
import { fileURLToPath } from 'node:url';
import { exigir, rodar } from './conferir-publico.mjs';

export const PACOTES = ['api', 'migrate', 'web'].map((nome) => `oabnerwilliam/dotenv-${nome}`);

/** Como o GHCR diz "você não": qualquer outra falha não prova nada, e o Build para. */
const NEGADO = [401, 403, 404];

/** Se dá para listar as tags do pacote com esta credencial (vazia: sem login nenhum). */
async function lista(nome, credencial, buscar) {
  const pedir = async (url, autorizacao) => {
    const resposta = await buscar(url, {
      headers: autorizacao ? { Authorization: autorizacao } : {},
      signal: AbortSignal.timeout(10000),
    });
    if (NEGADO.includes(resposta.status)) return null;
    exigir(resposta.status === 200, `o GHCR respondeu ${resposta.status}`);
    return resposta;
  };

  const basico = credencial && `Basic ${Buffer.from(credencial).toString('base64')}`;
  const resposta = await pedir(
    `https://ghcr.io/token?service=ghcr.io&scope=repository:${nome}:pull`,
    basico,
  );
  if (!resposta) return false;
  const { token } = await resposta.json();
  return Boolean(await pedir(`https://ghcr.io/v2/${nome}/tags/list?n=1`, `Bearer ${token}`));
}

export async function exigirPacotePrivado(nome, credencial, buscar = fetch) {
  exigir(
    !(await lista(nome, '', buscar)),
    `${nome} é PÚBLICO: apague o pacote no GitHub e crie de novo, privado (docs/operacao/vps.md)`,
  );
  exigir(
    await lista(nome, credencial, buscar),
    `${nome} não existe ou o repositório não tem acesso: crie o pacote privado (docs/operacao/vps.md)`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const credencial = `${process.env.GHCR_USUARIO}:${process.env.GHCR_TOKEN}`;
  const itens = Object.fromEntries(
    PACOTES.map((nome) => [
      `Pacote ${nome} privado`,
      () => exigirPacotePrivado(nome, credencial),
    ]),
  );
  if (!(await rodar(itens))) process.exitCode = 1;
}
