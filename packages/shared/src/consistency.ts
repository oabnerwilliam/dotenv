// Consistência de branches (spec, seção 7): diz se os serviços de um ambiente estão rodando
// "a mesma coisa". Regra pura, sem banco e sem relógio.
import { createTicketExtractor } from './ticket';

// Tamanho máximo do nome de uma branch. Acima disso o ticket não é procurado: com alguns padrões
// (os que também casam com "nada") a busca fica lenta num texto muito longo.
export const BRANCH_MAX = 255;

type ServicoDoAmbiente = {
  nome: string;
  branch: string | null;
  branchBase: string;
  ordem: number;
};

export type AnaliseDeBranches = {
  // Serviços que têm branch registrada.
  total: number;
  // Quantos deles estão alinhados: o grupo de referência mais os que estão na própria base.
  alinhados: number;
  // Nomes dos serviços fora da referência, na ordem dos serviços.
  divergentes: string[];
  // Nome do primeiro serviço da referência, cuja branch representa o ambiente. Só quando todos
  // estão na própria base, é o primeiro serviço pela ordem.
  principal: string | null;
};

type ServicoComBranch = {
  nome: string;
  branch: string;
  naBase: boolean;
  ticket: string | null;
};

// Duas branches combinam pelo nome ou pelo ticket. Quem está na própria base nem chega aqui:
// é neutro e fica fora dos grupos.
function combinam(a: ServicoComBranch, b: ServicoComBranch): boolean {
  return a.branch === b.branch || (a.ticket !== null && a.ticket === b.ticket);
}

// Separa os serviços em grupos. A união é transitiva: quem combina com qualquer integrante de um
// grupo entra nele, e um serviço que combina com dois grupos junta os dois num só.
function agrupar(servicos: ServicoComBranch[]): ServicoComBranch[][] {
  let grupos: ServicoComBranch[][] = [];
  for (const servico of servicos) {
    const ligados = grupos.filter((grupo) => grupo.some((outro) => combinam(outro, servico)));
    const soltos = grupos.filter((grupo) => !ligados.includes(grupo));
    grupos = [...soltos, [...ligados.flat(), servico]];
  }
  return grupos;
}

export function analisarBranches(input: {
  servicos: ServicoDoAmbiente[];
  regexTicket: string;
  ticketDoAmbiente: string | null;
  // Para várias análises do mesmo projeto dividirem o resultado já calculado de cada texto.
  extrair?: (texto: string) => string | null;
}): AnaliseDeBranches {
  const extrair = input.extrair ?? createTicketExtractor(input.regexTicket);

  // O `sort` altera o próprio array, por isso trabalha numa cópia. O nome desempata duas
  // posições iguais, para a ordem de entrada nunca mudar o resultado.
  const comBranch = [...input.servicos]
    .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome))
    .flatMap(({ nome, branch, branchBase }): ServicoComBranch[] => {
      if (!branch) return [];
      const ticket = branch.length > BRANCH_MAX ? null : extrair(branch);
      return [{ nome, branch, naBase: branch === branchBase, ticket }];
    });

  // O extrator devolve o ticket em maiúsculas; o do ambiente é comparado do mesmo jeito.
  const ticketDoAmbiente = input.ticketDoAmbiente?.toUpperCase() || null;
  const temOTicket = (grupo: ServicoComBranch[]) =>
    ticketDoAmbiente !== null && grupo.some((servico) => servico.ticket === ticketDoAmbiente);
  const primeiraPosicao = (grupo: ServicoComBranch[]) =>
    Math.min(...grupo.map((servico) => comBranch.indexOf(servico)));

  // Quem está na própria base é neutro (nunca diverge); só as branches com nome próprio formam
  // grupos. Duas features sem nada em comum continuam em grupos separados.
  const neutros = comBranch.filter((servico) => servico.naBase);
  const proprios = comBranch.filter((servico) => !servico.naBase);

  // A referência é o primeiro grupo depois de ordenar por: tamanho, ticket do ambiente e posição
  // do primeiro serviço. Sem branch própria, não há grupo e a referência fica vazia.
  const [referencia = []] = agrupar(proprios).sort(
    (a, b) =>
      b.length - a.length ||
      Number(temOTicket(b)) - Number(temOTicket(a)) ||
      primeiraPosicao(a) - primeiraPosicao(b),
  );

  const alinhados = comBranch.filter((servico) => servico.naBase || referencia.includes(servico));
  const fora = proprios.filter((servico) => !referencia.includes(servico));

  return {
    total: comBranch.length,
    alinhados: alinhados.length,
    divergentes: fora.map((servico) => servico.nome),
    // O primeiro da referência; sem ela, todos estão na base e vale o primeiro pela ordem.
    principal: (referencia[0] ?? neutros[0])?.nome ?? null,
  };
}
