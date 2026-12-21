import {
  addIngestRepositorySchema,
  type AddIngestRepository,
  generateIngestTokenSchema,
  type GenerateIngestToken,
  type IngestRepository,
  type IngestTokenCreated,
  type PipelineNoticeView,
} from '@env/shared';
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { AdminOnly, CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { ZodValidationPipe } from '../common/zod.pipe';
import { IngestRepositoriesService } from './ingest-repositories.service';
import { PipelineNoticeService } from './pipeline-notice.service';

// Qualquer membro vê o estado e os avisos; gerar o token e autorizar repositórios é só de admin. O `teamId` vem do
// `@CurrentMember()`, nunca da URL. Nenhuma resposta de leitura traz o token.
@Controller('projects/:project/pipeline-notice')
export class PipelineNoticeController {
  constructor(
    private readonly notice: PipelineNoticeService,
    private readonly repositories: IngestRepositoriesService,
  ) {}

  @Get()
  get(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Req() request: Request,
  ): Promise<PipelineNoticeView> {
    return this.notice.get(member.teamId, project, {
      protocol: request.protocol,
      host: request.get('host'),
    });
  }

  // Gera o token; com `replace: true`, troca o anterior. Responde 200 (e não 201): pode ser uma
  // troca, não um recurso novo.
  @AdminOnly()
  @HttpCode(200)
  @Post('token')
  generate(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Body(new ZodValidationPipe(generateIngestTokenSchema)) body: GenerateIngestToken,
  ): Promise<IngestTokenCreated> {
    return this.notice.generate(member, project, body);
  }

  // Autoriza um repositório a avisar o projeto pela identidade do job.
  @AdminOnly()
  @Post('repositories')
  addRepository(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Body(new ZodValidationPipe(addIngestRepositorySchema)) body: AddIngestRepository,
  ): Promise<IngestRepository> {
    return this.repositories.add(member, project, body);
  }

  // Retira a autorização: vale na hora, para o próximo aviso.
  @AdminOnly()
  @HttpCode(204)
  @Delete('repositories/:id')
  removeRepository(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Param('id') id: string,
  ): Promise<void> {
    return this.repositories.remove(member, project, id);
  }
}
