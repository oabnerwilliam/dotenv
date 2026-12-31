// O estado que mora no endereço (nuqs): um parser por parâmetro. Valor desconhecido vira `null`.
import { envStatusSchema, eventTypeSchema, OBSERVATIONS_MAX_PAGE, slugSchema } from '@env/shared';
import { createParser, parseAsStringLiteral } from 'nuqs';
import { PERIODOS } from '../features/history/utils/constants';

/**
 * `?destaque=<status>`: a coluna destacada no board. Com `shallow: false` o react-router fica
 * sabendo da mudança, e os links montados a partir do endereço atual levam o destaque junto.
 */
export const destaqueParser = parseAsStringLiteral(envStatusSchema.options).withOptions({
  shallow: false,
});

/**
 * `?acao=<ação>`: a ação aberta por cima do modal do ambiente. `reservar`, `liberar` e `bloquear`
 * abrem o modal da ação (desbloquear é um clique, sem modal). Valor desconhecido vira `null`,
 * inclusive o `editar` de links antigos: os campos se editam no próprio modal. Quem grava usa
 * `history: 'replace'`, para não encher o histórico.
 */
export const acaoParser = parseAsStringLiteral([
  'reservar',
  'liberar',
  'bloquear',
] as const).withOptions({
  shallow: false,
});

/**
 * Os filtros do histórico: `?ambiente=<slug>&tipo=<tipo>&periodo=<hoje|7d|30d>`. Valor
 * desconhecido volta ao padrão (sem ambiente, sem tipo, 7 dias). Quem grava usa
 * `history: 'replace'`: trocar de filtro não enche o histórico do navegador.
 */
export const historyParsers = {
  ambiente: createParser<string>({
    parse: (value) => (slugSchema.safeParse(value).success ? value : null),
    serialize: (value) => value,
  }).withOptions({ shallow: false, history: 'replace' }),
  tipo: parseAsStringLiteral(eventTypeSchema.options).withOptions({
    shallow: false,
    history: 'replace',
  }),
  periodo: parseAsStringLiteral(PERIODOS).withDefault('7d').withOptions({
    shallow: false,
    history: 'replace',
  }),
};

/**
 * `?avisos=<n>`: a página dos "Deploys recentes". Só dígitos; outro valor vale a primeira. Acima do
 * teto da API vale o teto, que ela responde com a última página. Quem grava usa
 * `history: 'replace'`: trocar de página não enche o histórico do navegador.
 */
export const avisosParser = createParser<number>({
  parse: (value) =>
    /^[1-9]\d*$/.test(value) ? Math.min(Number(value), OBSERVATIONS_MAX_PAGE) : null,
  serialize: String,
})
  .withDefault(1)
  .withOptions({ shallow: false, history: 'replace' });

/**
 * `?leitura=codigo|tarefas`: a aba aberta nas "Leituras das conexões". Sem o parâmetro, ou com um
 * valor desconhecido, abre Código. Quem grava usa `history: 'replace'`: trocar de aba não enche o
 * histórico do navegador.
 */
export const LEITURAS = ['codigo', 'tarefas'] as const;
export type Leitura = (typeof LEITURAS)[number];
export const leituraParser = parseAsStringLiteral(LEITURAS)
  .withDefault('codigo')
  .withOptions({ shallow: false });
