// O padrão do ticket é uma expressão regular escrita por quem usa o app. O `RegExp` do
// JavaScript volta atrás para tentar de novo e, com um padrão como `(a+)+$`, trava o processo.
// O RE2 (`re2js`) não volta atrás: o tempo cresce em linha reta com o tamanho do texto. Em troca,
// não tem referência a grupo (`\1`) nem olhar adiante ou para trás.
import { RE2JS } from 're2js';

const PATTERN_MAX = 100;

// Tempo linear não é tempo pequeno: cada caractere do texto custa na proporção do tamanho do
// padrão já compilado, e `a{1000}` ocupa poucas letras e vira mil instruções.
const PROGRAM_MAX = 1000;

export const TICKET_REGEX_REQUIRED = 'Informe o padrão do ticket.';
export const TICKET_REGEX_INVALID = 'Este padrão é inválido ou não é suportado.';
const TOO_LONG = `O padrão pode ter no máximo ${PATTERN_MAX} caracteres.`;
const TOO_COMPLEX = 'Este padrão é complexo demais. Simplifique.';

// Validar e extrair passam por aqui, para só rodar um padrão que poderia ser salvo.
function compile(pattern: string): { regex: RE2JS } | { error: string } {
  if (pattern === '') return { error: TICKET_REGEX_REQUIRED };
  // Antes de compilar: o texto longo nem chega ao motor.
  if (pattern.length > PATTERN_MAX) return { error: TOO_LONG };

  let regex: RE2JS;
  try {
    regex = RE2JS.compile(pattern, RE2JS.CASE_INSENSITIVE);
  } catch {
    return { error: TICKET_REGEX_INVALID };
  }

  return regex.programSize() > PROGRAM_MAX ? { error: TOO_COMPLEX } : { regex };
}

// A mensagem de erro do padrão, ou `null` se ele pode ser usado.
export function validateTicketRegex(pattern: string): string | null {
  const result = compile(pattern);
  return 'error' in result ? result.error : null;
}

// Compila o padrão uma vez e devolve a função que procura o ticket, para usar em vários textos.
// A função devolve a primeira ocorrência não vazia (num nome de branch), em maiúsculas, ou `null`
// se não houver ou se o padrão não puder ser usado: quem lê nunca recebe uma exceção.
export function createTicketExtractor(pattern: string): (texto: string) => string | null {
  const result = compile(pattern);
  if ('error' in result) return () => null;

  // O mesmo texto de branch se repete entre ambientes: o resultado fica guardado por texto.
  const known = new Map<string, string | null>();
  return (texto) => {
    const cached = known.get(texto);
    if (cached !== undefined) return cached;
    const matcher = result.regex.matcher(texto);
    let ticket: string | null = null;
    // Um padrão como `\d*` também casa com "nada"; essas ocorrências são puladas.
    while (ticket === null && matcher.find()) {
      const found = matcher.group();
      if (found) ticket = found.toUpperCase();
    }
    known.set(texto, ticket);
    return ticket;
  };
}

// O mesmo, para um texto só.
export function extractTicket(texto: string, pattern: string): string | null {
  return createTicketExtractor(pattern)(texto);
}
