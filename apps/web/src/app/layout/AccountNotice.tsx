import { useEffect } from 'react';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { MAX_ACCOUNTS } from '../../lib/accounts';
import { useAccountNotice } from '../../lib/useAccountNotice';

/** A faixa de "Adicionar conta" que não deu certo. O texto é fixo: nada vem do endereço. */
export function AccountNotice() {
  const { visible, reveal, dismiss } = useAccountNotice();

  useEffect(reveal, [reveal]);

  if (!visible) return null;

  return (
    <Banner
      status="bloqueado"
      title="Não foi possível adicionar a conta"
      actions={
        <Button variant="ghost" size="sm" aria-label="Fechar aviso" onClick={dismiss}>
          Fechar
        </Button>
      }
    >
      O login não foi concluído ou este navegador já tem {MAX_ACCOUNTS} contas. As contas salvas
      continuam como estavam.
    </Banner>
  );
}
