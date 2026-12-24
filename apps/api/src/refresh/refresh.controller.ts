import type { BoardRefresh, CodeRefresh } from '@env/shared';
import { Controller, HttpCode, Param, Post } from '@nestjs/common';
import { AdminOnly, CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { RefreshService } from './refresh.service';

// Só admin dispara leitura nas plataformas. A equipe vem do `@CurrentMember()`, nunca da URL.
@Controller('projects/:project')
export class RefreshController {
  constructor(private readonly refresher: RefreshService) {}

  /** "Atualizar o board". */
  @AdminOnly()
  @HttpCode(200)
  @Post('refresh')
  board(
    @CurrentMember() member: Member,
    @Param('project') project: string,
  ): Promise<BoardRefresh> {
    return this.refresher.refreshBoard(member.teamId, project);
  }

  /** "Atualizar agora" da aba Código das Leituras das conexões. */
  @AdminOnly()
  @HttpCode(200)
  @Post('deploy-reading/refresh')
  code(@CurrentMember() member: Member, @Param('project') project: string): Promise<CodeRefresh> {
    return this.refresher.refreshCode(member.teamId, project);
  }
}
