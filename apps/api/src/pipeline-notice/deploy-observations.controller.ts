import {
  observationPageQuerySchema,
  type ObservationPage,
  type ObservationPageQuery,
} from '@env/shared';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { ZodValidationPipe } from '../common/zod.pipe';
import { PipelineNoticeService } from './pipeline-notice.service';

// Os deploys recentes, uma página por vez. Qualquer membro vê; o `teamId` vem do
// `@CurrentMember()`, nunca da URL.
@Controller('projects/:project/deploy-observations')
export class DeployObservationsController {
  constructor(private readonly notice: PipelineNoticeService) {}

  @Get()
  list(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Query(new ZodValidationPipe(observationPageQuerySchema)) query: ObservationPageQuery,
  ): Promise<ObservationPage> {
    return this.notice.observations(member.teamId, project, query.page);
  }
}
