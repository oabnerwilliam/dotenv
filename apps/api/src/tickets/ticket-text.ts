import { sanitizeName } from '@env/shared';

/**
 * Texto que vem da plataforma de tarefas (título, status, chave), pronto para gravar: sem
 * caracteres de controle nem invisíveis (o formulário de edição os recusaria) e cortado em `max`
 * caracteres, contando um emoji como um só. Vazio quando nada do que sobra desenha.
 */
export function platformText(value: string, max: number): string {
  const clean = sanitizeName(value);
  return Array.from(clean).slice(0, max).join('').trimEnd();
}
