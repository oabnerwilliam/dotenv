import { SEARCH_LIMIT, type TeamSearchResult } from '@env/shared';
import { Injectable } from '@nestjs/common';
import { IdentityVerifier } from '../auth/identity-verifier';
import type { VerifiedToken } from '../auth/token-verifier';
import { AccountThrottle } from '../common/account-throttle';
import { PrismaService } from '../prisma/prisma.service';
import { assertNoTeam, requireVerifiedEmail } from './applicant';
import { SEARCH_BUCKET } from './limits';

// Busca de equipes pelo nome, para quem ainda não tem equipe. Só aparece quem escolheu aparecer
// (`discoverable`); a resposta tem só o nome e o endereço.
@Injectable()
export class TeamSearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: IdentityVerifier,
    private readonly throttle: AccountThrottle,
  ) {}

  async search(auth: VerifiedToken, text: string): Promise<TeamSearchResult[]> {
    const email = await requireVerifiedEmail(this.identity, auth);
    // Sem este limite, a busca permitiria varrer os nomes de todas as equipes liberadas.
    this.throttle.consume(SEARCH_BUCKET.name, auth.supabaseId, SEARCH_BUCKET.limit);
    await assertNoTeam(this.prisma, email, auth.supabaseId);

    return this.prisma.team.findMany({
      where: { discoverable: true, name: { contains: escapeLike(text), mode: 'insensitive' } },
      orderBy: [{ name: 'asc' }, { slug: 'asc' }],
      take: SEARCH_LIMIT,
      select: { name: true, slug: true },
    });
  }
}

// O `contains` do Prisma vira um `ILIKE` e não escapa os curingas: `%` e `_` valeriam como
// padrão (`ac_e` acharia "Acme"). Com a barra invertida na frente, o texto é sempre literal.
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}
