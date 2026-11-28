import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import type { Env } from '../src/config/env';
import { supabaseStatus } from './support/supabase-status';

// Os testes de unidade simulam o Supabase. Este confere, no Auth local, as respostas em que a
// religação de um membro se apoia: conta que existe e conta excluída.
describe('IdentityVerifier no Supabase local', () => {
  // `supabase status` e as chamadas ao Auth podem passar dos 5 s do padrão.
  it('accountExists acompanha a conta no Supabase local', async () => {
    const { API_URL, SECRET_KEY } = supabaseStatus();
    const supabase = createClient(API_URL, SECRET_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const verifier = new IdentityVerifier({ AUTH_TEST_MODE: false } as Env, supabase);

    // Endereço novo a cada execução e sempre fictício: o Auth local é o mesmo do desenvolvimento.
    const { data, error } = await supabase.auth.admin.createUser({
      email: `${randomUUID()}@acme.example`,
      email_confirm: true,
    });
    if (error) throw new Error(`Falha ao criar a conta de teste: ${error.message}`);
    const { id } = data.user;

    let deleted = false;
    try {
      await expect(verifier.accountExists(id)).resolves.toBe(true);

      const removal = await supabase.auth.admin.deleteUser(id);
      expect(removal.error).toBeNull();
      deleted = true;

      await expect(verifier.accountExists(id)).resolves.toBe(false);
    } finally {
      // A conta não sobra no Auth quando o teste falha no meio.
      if (!deleted) await supabase.auth.admin.deleteUser(id);
    }
  }, 30_000);
});
