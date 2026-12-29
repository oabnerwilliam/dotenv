// Reconhece um comando que rodaria a suíte inteira, para o hook pedir confirmação. Só lê o texto:
// não enxerga suíte chamada de dentro de um script nem com o nome montado em variável.

// Opções que levam o valor no argumento seguinte: o valor não é um filtro de arquivo.
const WITH_VALUE = new Set([
  '-c',
  '--config',
  '-t',
  '--testNamePattern',
  '-g',
  '--grep',
  '-w',
  '-j',
  '--workers',
  '--maxWorkers',
  '--reporter',
  '--reporters',
  '--project',
  '--pool',
  '--root',
  '--rootDir',
  '--dir',
  '--testTimeout',
  '--environment',
  '--outputFile',
  '--retries',
  '--retry',
  '--bail',
  '--timeout',
  '--global-timeout',
  '--max-failures',
  '--repeat-each',
  '--shard',
  '--trace',
  '--output',
]);
const PNPM_WITH_VALUE = new Set(['--filter', '-F', '-C', '--dir']);
// Uma pasta destas é o app inteiro, não um recorte.
const WHOLE = /^(\.|(\.[\\/])?(src|test|e2e)[\\/]?)$/;

/** Separa o comando em trechos (`&&`, `|`, `;`, parênteses, linhas) e cada um em argumentos. */
function segments(command) {
  const result = [[]];
  let word = null;
  let quote = null;
  const endWord = () => {
    if (word !== null) result.at(-1).push(word);
    word = null;
  };
  const text = command.replace(/[\\`]\r?\n/g, ' ');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      // `\"` no fim do trecho é uma pasta do Windows (`"d:\x\"; ...`), não aspas escapadas.
      const escaped =
        quote === '"' &&
        c === '\\' &&
        text[i + 1] === '"' &&
        !/^[ \t]*([;&|)\r\n]|$)/.test(text.slice(i + 2));
      if (c === quote) quote = null;
      else if (escaped) word += text[++i];
      else word += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      word ??= '';
    } else if (c === ' ' || c === '\t') {
      endWord();
    } else if ('\n\r;|()'.includes(c) || (c === '&' && text[i - 1] !== '>')) {
      endWord();
      result.push([]);
    } else {
      word = (word ?? '') + c;
    }
  }
  endWord();
  return result;
}

/** Tira redirecionamentos, chaves de bloco e o que vem antes do comando (`do`, `x=`, `$x =`). */
function clean(words) {
  const args = [];
  for (let i = 0; i < words.length; i++) {
    const redirect = words[i].match(/^[\d*]*(>>?|<)(.*)$/);
    if (redirect) {
      if (redirect[2] === '') i++;
      continue;
    }
    if (words[i] !== '{' && words[i] !== '}') args.push(words[i]);
  }
  while (args.length > 0) {
    if (/^\$[\w:]+$/.test(args[0]) && args[1] === '=') args.splice(0, 2);
    else if (/^(do|then|else|!)$|^\$?[\w:]+=/.test(args[0])) args.shift();
    else break;
  }
  return args;
}

function filters(args) {
  const found = [];
  for (let i = 0; i < args.length; i++) {
    if (WITH_VALUE.has(args[i])) i++;
    else if (!args[i].startsWith('-') && !WHOLE.test(args[i])) found.push(args[i]);
  }
  return found;
}

const has = (args, ...flags) => args.some((a) => flags.includes(a.split('=')[0]));
const informative = (args) => has(args, '--help', '-h', '--version', '-v');

const RUNNERS = {
  vitest(args) {
    const sub = ['run', 'watch', 'related', 'list', 'bench'].includes(args[0]) ? args[0] : null;
    const rest = sub ? args.slice(1) : args;
    if (sub === 'list' || informative(rest)) return false;
    // `related` e `--changed` seguem o grafo de imports, que aqui chega a quase tudo.
    return sub === 'related' || has(rest, '--changed') || filters(rest).length === 0;
  },
  jest(args) {
    if (informative(args) || has(args, '--listTests')) return false;
    if (has(args, '--changedSince', '--onlyChanged', '-o', '--findRelatedTests', '--all'))
      return true;
    return filters(args).length === 0 && !has(args, '--testPathPattern', '--testPathPatterns');
  },
  playwright(args) {
    if (args[0] !== 'test') return false;
    const rest = args.slice(1);
    return !informative(rest) && !has(rest, '--list') && filters(rest).length === 0;
  },
};

function isFull(args) {
  const [head = '', ...rest] = args;
  const name = head.split(/[\\/]/).at(-1).replace(/\.(cmd|exe)$/, '');
  if (Object.hasOwn(RUNNERS, name)) return RUNNERS[name](rest);
  const skipFlags = (i) => {
    while (rest[i]?.startsWith('-')) i += PNPM_WITH_VALUE.has(rest[i]) ? 2 : 1;
    return i;
  };
  if (name === 'npx') return isFull(rest.slice(skipFlags(0)));
  if (name === 'corepack' || name === 'time') return isFull(rest);
  if (name === 'timeout') return isFull(rest.slice(1));
  if (name === 'node') return /gates-changed\.mjs$/.test(rest[0] ?? '') && rest.includes('--all');
  if (name !== 'pnpm' && name !== 'npm') return false;

  let i = skipFlags(0);
  if (rest[i] === 'run') i = skipFlags(i + 1);
  const script = rest[i];
  const scriptArgs = rest.slice(i + 1);
  if (script === 'exec' || script === 'dlx') return isFull(scriptArgs);
  if (script === 'test' || script === 't') return true;
  if (script === 'test:e2e') return filters(scriptArgs).length === 0;
  if (script === 'gates') return scriptArgs.includes('--all');
  return isFull(rest.slice(i));
}

/** O motivo para pedir confirmação, ou `null` quando o comando roda só uma parte. */
export function suiteReason(command) {
  const full = segments(command).map(clean).find(isFull);
  if (!full) return null;
  return `Suíte completa (${full.join(' ')}): o local roda só o necessário e o CI roda tudo. Aprove só se você pediu.`;
}
