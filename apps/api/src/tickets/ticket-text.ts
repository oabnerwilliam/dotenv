import { sanitizeName } from '@env/shared';

/**
 * Texto que vem da plataforma de tarefas (título, status, chave), pronto para gravar: sem
 * caracteres de controle nem invisíveis (o formulário de edição os recusaria) e cortado em `max`
 * pela mesma conta da validação (`.max()` do zod, em que um emoji vale 2), sem partir um emoji ao
 * meio. Vazio quando nada do que sobra desenha.
 */
export function platformText(value: string, max: number): string {
  let cut = '';
  for (const char of sanitizeName(value)) {
    if (cut.length + char.length > max) break;
    cut += char;
  }
  return cut.trimEnd();
}
