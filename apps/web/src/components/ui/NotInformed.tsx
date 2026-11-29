/** Um dado que não foi informado: travessão na tela, por extenso para o leitor de tela. */
export function NotInformed() {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">Não informado</span>
    </>
  );
}
