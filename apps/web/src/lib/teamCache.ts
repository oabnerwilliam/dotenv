import type { QueryClient } from '@tanstack/react-query';

/**
 * Esquece tudo o que veio da equipe antiga, menos o `/me`: membros, projetos, conexões, boards,
 * pedidos. As chaves levam só a pessoa, não a equipe; sem isto, quem sai de uma equipe e entra em
 * outra veria (e, num dado ainda "fresco", até a próxima consulta) as listas da primeira.
 *
 * Chamar logo depois de gravar o novo `/me`. O esquecimento fica para a rodada seguinte: antes,
 * a tela da equipe antiga ainda está montada e pediria os dados de novo por conta própria. Só as
 * consultas que já existem agora são zeradas, não as que a tela nova abrir nesse meio-tempo; as
 * que estão em uso (mesma chave na equipe nova) são pedidas de novo, do zero.
 */
export function forgetTeamData(client: QueryClient): void {
  const old = new Set(
    client
      .getQueryCache()
      .getAll()
      .filter((q) => q.queryKey[0] !== 'me'),
  );
  setTimeout(() => {
    void client.resetQueries({ predicate: (query) => old.has(query) }).catch(() => undefined);
  }, 0);
}
