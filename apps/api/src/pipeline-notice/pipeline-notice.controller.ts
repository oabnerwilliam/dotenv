import {
  generateIngestTokenSchema,
  type GenerateIngestToken,
  type IngestTokenCreated,
  type PipelineNoticeView,
} from '@env/shared';
import { Body, Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { AdminOnly, CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { ZodValidationPipe } from '../common/zod.pipe';
import { PipelineNoticeService } from './pipeline-notice.service';

// Qualquer membro vê o estado e os avisos; gerar o token é só de admin. O `teamId` vem do
// `@CurrentMember()`, nunca da URL. Nenhuma resposta de leitura traz o token.
@Controller('projects/:project/pipeline-notice')
export class PipelineNoticeController {
  constructor(private readonly notice: PipelineNoticeService) {}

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
}
