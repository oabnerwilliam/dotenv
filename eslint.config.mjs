import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const WEB_FILES = ['apps/web/**/*.{js,jsx,ts,tsx}'];

// Pastas do web já no padrão de arquitetura (ADR 0019). Cada história `arq` acrescenta as suas.
const WEB_PATTERN_FILES = [
  'apps/web/src/features/{actions,board,connections,environment,history,join,members,pipeline-notice,projects,settings,team,tickets}/**/*.{ts,tsx}',
];

// Como atributo JSX e como chave de objeto, que chega ao React por spread ou `createElement`.
const NO_INNER_HTML = [
  "JSXAttribute[name.name='dangerouslySetInnerHTML']",
  "Property[key.name='dangerouslySetInnerHTML']",
  "Property[key.value='dangerouslySetInnerHTML']",
].map((selector) => ({
  selector,
  message: 'dangerouslySetInnerHTML é proibido (risco de XSS).',
}));

export default defineConfig(
  globalIgnores([
    '**/dist/**',
    '**/coverage/**',
    'apps/api/src/generated/**',
    'playwright-report/**',
    'test-results/**',
    'docs/**',
  ]),
  js.configs.recommended,
  // Sem as regras com tipos: assim o lint não depende de build.
  tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      'no-restricted-syntax': ['error', ...NO_INNER_HTML],
    },
  },
  {
    files: WEB_FILES,
    extends: [reactHooks.configs.flat.recommended, jsxA11y.flatConfigs.recommended],
    languageOptions: { globals: globals.browser },
  },
  {
    files: WEB_PATTERN_FILES,
    ignores: ['**/__tests__/**'],
    // Arrow functions em `const`. Não usar `no-restricted-syntax` aqui: substituiria a proibição
    // de `dangerouslySetInnerHTML`.
    rules: { 'func-style': ['error', 'expression'] },
  },
);
