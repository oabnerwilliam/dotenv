import {
  type BlockInput,
  blockSchema,
  dismissDeployNoticeSchema,
  type DismissDeployNoticeInput,
  type EditEnvironment,
  type Environment,
  type EnvironmentInput,
  type EnvironmentUpdate,
  environmentUpdateSchema,
  type EnvironmentView,
  editEnvironmentSchema,
  environmentInputSchema,
  type ReleaseInput,
  type ReserveInput,
  type RestoreDevInput,
  type RestoreServiceInput,
  restoreDevSchema,
  releaseSchema,
  reserveSchema,
  restoreServiceSchema,
  type UnblockInput,
  unblockSchema,
  type UseInput,
  useSchema,
} from '@env/shared';
import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { ZodValidationPipe } from '../common/zod.pipe';
import { EnvironmentsService } from './environments.service';

// Admins e membros: o `TeamGuard` global já exige token e equipe. A equipe e quem age vêm só do
// `@CurrentMember()`, nunca do corpo ou da URL.
@Controller('projects/:project/environments')
export class EnvironmentsController {
  constructor(private readonly environments: EnvironmentsService) {}

  @Get()
  list(@CurrentMember() member: Member, @Param('project') project: string): Promise<Environment[]> {
    return this.environments.list(member.teamId, project);
  }

  @Post()
  create(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Body(new ZodValidationPipe(environmentInputSchema)) body: EnvironmentInput,
  ): Promise<Environment> {
    return this.environments.create(member, project, body);
  }

  @Patch(':env')
  update(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Param('env') env: string,
    @Body(new ZodValidationPipe(environmentUpdateSchema)) body: EnvironmentUpdate,
  ): Promise<Environment> {
    return this.environments.update(member.teamId, project, env, body);
  }

  // Rota própria: o cadastro (acima) tem a sua versão (`settingsVersion`) e não gera evento.
  @Patch(':env/details')
  editDetails(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Param('env') env: string,
    @Body(new ZodValidationPipe(editEnvironmentSchema)) body: EditEnvironment,
  ): Promise<EnvironmentView> {
    return this.environments.editDetails(member, project, env, body);
  }

  // Um `POST` responderia 201, mas arquivar não cria nada.
  @HttpCode(200)
  @Post(':env/archive')
  archive(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Param('env') env: string,
  ): Promise<Environment> {
    return this.environments.archive(member, project, env);
  }

  // Cria uma reserva: 201 e o ambiente como ficou.
  @Post(':env/reservation')
  reserve(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Param('env') env: string,
    @Body(new ZodValidationPipe(reserveSchema)) body: ReserveInput,
  ): Promise<EnvironmentView> {
    return this.environments.reserve(member, project, env, body);
  }

  @HttpCode(200)
  @Post(':env/release')
  release(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Param('env') env: string,
    @Body(new ZodValidationPipe(releaseSchema)) body: ReleaseInput,
  ): Promise<EnvironmentView> {
    return this.environments.release(member, project, env, body);
  }

  // "Usar": livre ou reservado vira "em uso"; 200 e o ambiente como ficou.
  @HttpCode(200)
  @Post(':env/use')
  use(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Param('env') env: string,
    @Body(new ZodValidationPipe(useSchema)) body: UseInput,
  ): Promise<EnvironmentView> {
    return this.environments.use(member, project, env, body);
  }

  // "Foi engano": dispensa o aviso de deploy em ambiente reservado.
  @HttpCode(200)
  @Post(':env/deploy-notice/dismiss')
  dismissDeployNotice(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Param('env') env: string,
    @Body(new ZodValidationPipe(dismissDeployNoticeSchema)) body: DismissDeployNoticeInput,
  ): Promise<EnvironmentView> {
    return this.environments.dismissDeployNotice(member, project, env, body);
  }

  // Cria um bloqueio: 201 e o ambiente como ficou.
  @Post(':env/block')
  block(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Param('env') env: string,
    @Body(new ZodValidationPipe(blockSchema)) body: BlockInput,
  ): Promise<EnvironmentView> {
    return this.environments.block(member, project, env, body);
  }

  // "Restaurar": a branch e a data do serviço voltam ao último deploy observado.
  @HttpCode(200)
  @Post(':env/services/:service/restore')
  restore(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Param('env') env: string,
    @Param('service') service: string,
    @Body(new ZodValidationPipe(restoreServiceSchema)) body: RestoreServiceInput,
  ): Promise<EnvironmentView> {
    return this.environments.restoreService(member, project, env, service, body);
  }

  // "Restaurar" o Dev: ele volta ao responsável do ticket.
  @HttpCode(200)
  @Post(':env/dev/restore')
  restoreDev(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Param('env') env: string,
    @Body(new ZodValidationPipe(restoreDevSchema)) body: RestoreDevInput,
  ): Promise<EnvironmentView> {
    return this.environments.restoreDev(member, project, env, body);
  }

  @HttpCode(200)
  @Post(':env/unblock')
  unblock(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Param('env') env: string,
    @Body(new ZodValidationPipe(unblockSchema)) body: UnblockInput,
  ): Promise<EnvironmentView> {
    return this.environments.unblock(member, project, env, body);
  }
}
