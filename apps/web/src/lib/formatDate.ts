// Dia, mês e ano no fuso do navegador, como a tela mostra as datas de convites e pedidos.
const DATE = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export const formatDate = (iso: string) => DATE.format(new Date(iso));
