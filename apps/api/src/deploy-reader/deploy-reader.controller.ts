import type { DeployReading } from '@env/shared';
import { Controller, HttpCode, Param, Post } from '@nestjs/common';
import { AdminOnly, CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { DeployReaderService } from './deploy-reader.service';

// "Atualizar agora": só admin. A equipe vem do `@CurrentMember()`, nunca da URL.
@Controller('projects/:project/deploy-reading')
export class DeployReaderController {
  constructor(private readonly reader: DeployReaderService) {}

  @AdminOnly()
  @HttpCode(200)
  @Post('refresh')
  refresh(
    @CurrentMember() member: Member,
    @Param('project') project: string,
  ): Promise<DeployReading> {
    return this.reader.refresh(member.teamId, project);
  }
}
