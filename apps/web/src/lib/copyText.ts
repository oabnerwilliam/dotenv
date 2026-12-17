/** Copia para a área de transferência; `false` se o navegador não deixou (ex.: sem https). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
