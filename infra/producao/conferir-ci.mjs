// Antes de o Build construir: o código deste commit da `main` passou no CI (ADR 0018). Vale o CI da
// própria `main` ou, enquanto ele não termina, o do PR, se o conteúdo for idêntico.
// Uso: COMMIT=... REPOSITORIO=dono/nome GH_TOKEN=... node infra/producao/conferir-ci.mjs
import { fileURLToPath } from 'node:url';
import { exigir } from './conferir-publico.mjs';

/** Pede à API do GitHub um caminho do repositório. Só o 200 vale: na dúvida, o Build para. */
export function consultarGitHub(repositorio, token, buscar = fetch) {
  return async (caminho) => {
    const resposta = await buscar(`https://api.github.com/repos/${repositorio}/${caminho}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(10000),
    });
    exigir(resposta.status === 200, `O GitHub respondeu ${resposta.status} a ${caminho}.`);
    return resposta.json();
  };
}

/** A execução mais recente do CI com este filtro (a API devolve da mais nova para a mais antiga). */
async function ultimaExecucao(consultar, filtro) {
  const {
    workflow_runs: [execucao],
  } = await consultar(`actions/workflows/ci.yml/runs?${filtro}&per_page=1`);
  return execucao;
}

/** Diz por onde o commit foi conferido; se não foi, lança o motivo. */
export async function conferirCi(commit, consultar) {
  const daMain = await ultimaExecucao(consultar, `head_sha=${commit}&event=push&branch=main`);
  // Com o resultado da `main` pronto, só ele decide: um vermelho nunca é ignorado.
  if (daMain?.status === 'completed') {
    exigir(
      daMain.conclusion === 'success',
      `O CI da main não passou nesse commit (${daMain.conclusion}).`,
    );
    return { por: 'main' };
  }

  // Rodar de novo devolve a mesma execução ao andamento, e a falha anterior sumiria da conclusão.
  exigir(
    !daMain || daMain.run_attempt === 1,
    'O CI da main está sendo rodado de novo. Espere o CI da main.',
  );

  const exigirOuEsperar = (condicao, motivo) =>
    exigir(condicao, `O CI da main ainda não terminou e ${motivo}. Espere o CI da main.`);

  const pulls = await consultar(`commits/${commit}/pulls`);
  const pr = pulls.find(
    (pull) => pull.merged_at && pull.base.ref === 'main' && pull.merge_commit_sha === commit,
  );
  exigirOuEsperar(pr, 'o commit não veio de um PR');

  // A árvore é a identificação do conteúdo de todos os arquivos.
  const [daqui, doPr] = await Promise.all(
    [commit, pr.head.sha].map((sha) => consultar(`git/commits/${sha}`)),
  );
  exigirOuEsperar(
    daqui.tree.sha && daqui.tree.sha === doPr.tree.sha,
    `o conteúdo difere do PR #${pr.number}`,
  );

  // O CI do PR testa a junção dele com a base, e não o último commit sozinho. Só com o PR em dia
  // (contendo o commit anterior da `main`) as duas coisas são a mesma.
  const { behind_by: atrasado } = await consultar(
    `compare/${daqui.parents[0].sha}...${pr.head.sha}?per_page=1`,
  );
  exigirOuEsperar(atrasado === 0, `o PR #${pr.number} estava desatualizado em relação à main`);

  const execucao = await ultimaExecucao(consultar, `head_sha=${pr.head.sha}&event=pull_request`);
  exigirOuEsperar(execucao?.conclusion === 'success', `o CI do PR #${pr.number} não está verde`);
  return { por: 'pr', numero: pr.number };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { COMMIT, REPOSITORIO, GH_TOKEN } = process.env;
  try {
    exigir(COMMIT && REPOSITORIO && GH_TOKEN, 'Faltam COMMIT, REPOSITORIO ou GH_TOKEN.');
    const { por, numero } = await conferirCi(COMMIT, consultarGitHub(REPOSITORIO, GH_TOKEN));
    console.log(
      por === 'main'
        ? 'OK      CI conferido pela main'
        : `OK      CI conferido pelo PR #${numero}, com o mesmo conteúdo`,
    );
  } catch (erro) {
    console.log(`::error::${erro.message}`);
    process.exitCode = 1;
  }
}
