import { describe, expect, it } from 'vitest';
import { createTicketExtractor, extractTicket, validateTicketRegex } from '../ticket';

// O padrão de fábrica de um projeto (o `@default` do banco).
const DEFAULT = String.raw`[A-Z]+-\d+`;

const REQUIRED = 'Informe o padrão do ticket.';
const TOO_LONG = 'O padrão pode ter no máximo 100 caracteres.';
const INVALID = 'Este padrão é inválido ou não é suportado.';
const TOO_COMPLEX = 'Este padrão é complexo demais. Simplifique.';

describe('extractTicket', () => {
  it('extrai a primeira ocorrência em maiúsculas', () => {
    expect(extractTicket('feat/ac-12-x', DEFAULT)).toBe('AC-12');
    expect(extractTicket('fix/ATL-7-e-vega-9', DEFAULT)).toBe('ATL-7');
  });

  it('pula ocorrências vazias até achar texto', () => {
    expect(extractTicket('feat/12-x', String.raw`\d*`)).toBe('12');
  });

  it('sem ocorrência, padrão inválido ou ocorrência vazia devolvem null', () => {
    expect(extractTicket('main', DEFAULT)).toBeNull();
    expect(extractTicket('', DEFAULT)).toBeNull();
    expect(extractTicket('feat/ac-12', '(')).toBeNull();
    expect(extractTicket('feat/ac-12', String.raw`(a)\1`)).toBeNull();
    expect(extractTicket('feat/ac-12', 'z*')).toBeNull();
  });

  // As regras de salvar também valem na leitura: um padrão gravado por fora não chega a rodar.
  it('não executa um padrão que seria recusado ao salvar', () => {
    expect(extractTicket('a'.repeat(101), 'a'.repeat(101))).toBeNull();
    expect(extractTicket('a'.repeat(2000), 'a{1000}a{1000}')).toBeNull();
  });
});

describe('createTicketExtractor', () => {
  it.each([DEFAULT, String.raw`\d*`, 'z*', '(', ''])(
    'o extrator reutilizado devolve o mesmo que extractTicket: %s',
    (pattern) => {
      const extract = createTicketExtractor(pattern);

      // O mesmo extrator em vários textos, com repetição: uma busca não interfere na seguinte.
      for (const text of ['feat/ac-12-x', 'main', '', 'fix/ATL-7-e-vega-9', 'feat/ac-12-x']) {
        expect(extract(text)).toBe(extractTicket(text, pattern));
      }
    },
  );
});

describe('validateTicketRegex', () => {
  it('aceita o padrão de fábrica e um padrão de 100 caracteres', () => {
    expect(validateTicketRegex(DEFAULT)).toBeNull();
    expect(validateTicketRegex('a'.repeat(100))).toBeNull();
  });

  it.each([
    ['vazio', '', REQUIRED],
    ['101 caracteres', 'a'.repeat(101), TOO_LONG],
    ['parêntese aberto', '(', INVALID],
    ['referência a um grupo', String.raw`(a)\1`, INVALID],
    ['olhar adiante', '(?=a)', INVALID],
    ['olhar para trás', '(?<=a)b', INVALID],
    ['repetição acima do limite do RE2', 'a{1001}', INVALID],
  ])('recusa vazio, longo demais e não suportado: %s', (_label, pattern, message) => {
    expect(validateTicketRegex(pattern)).toBe(message);
  });

  it.each(['a{1000}b{1000}', 'a{1000}'.repeat(14), String.raw`(?:\b|\B){500}x`])(
    'recusa programa grande demais: %s',
    (pattern) => {
      expect(pattern.length).toBeLessThanOrEqual(100);
      expect(validateTicketRegex(pattern)).toBe(TOO_COMPLEX);
    },
  );

  it('aceita um padrão com repetições dentro do limite', () => {
    expect(validateTicketRegex(String.raw`(?:ATL|VEGA|LYRA|HYDRA)-\d{1,6}`)).toBeNull();
    expect(validateTicketRegex('a{990}')).toBeNull();
  });
});

describe('tempo de execução', () => {
  // No `RegExp` do JavaScript este padrão trava com poucas dezenas de caracteres.
  it('(a+)+$ contra 10 000 caracteres termina em menos de 1 s', () => {
    const text = `${'a'.repeat(10_000)}!`;
    const start = performance.now();

    expect(extractTicket(text, '(a+)+$')).toBeNull();
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe('createTicketExtractor guarda o resultado por texto', () => {
  it('devolve o mesmo resultado para o mesmo texto, inclusive quando não há ticket', () => {
    const extract = createTicketExtractor(String.raw`[A-Z]+-\d+`);

    expect(extract('feat/atl-12-x')).toBe('ATL-12');
    expect(extract('feat/atl-12-x')).toBe('ATL-12');
    expect(extract('sem-ticket')).toBeNull();
    expect(extract('sem-ticket')).toBeNull();
  });
});
