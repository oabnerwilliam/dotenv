import {
  type ConnectionCreate,
  connectionCreateSchema,
  type ConnectionUpdate,
  connectionUpdateSchema,
  type ConnectionView,
  type ProviderInfo,
} from '@env/shared';
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { AdminOnly, CurrentMember } from '../auth/decorators';
import type { Member as Actor } from '../auth/request';
import { ZodValidationPipe } from '../common/zod.pipe';
import { ConnectionsService } from './connections.service';

// O `TeamGuard` global já exige token e equipe; ver a lista é de qualquer membro, e toda escrita
// é `@AdminOnly()`. A equipe e quem age vêm só do `@CurrentMember()`, nunca do corpo ou da URL.
// Nenhuma resposta traz a credencial.
@Controller()
export class ConnectionsController {
  constructor(private readonly connections: ConnectionsService) {}

  @Get('connection-providers')
  providers(): ProviderInfo[] {
    return this.connections.listProviders();
  }

  @Get('connections')
  list(@CurrentMember() actor: Actor): Promise<ConnectionView[]> {
    return this.connections.list(actor.teamId);
  }

  @AdminOnly()
  @Post('connections')
  create(
    @CurrentMember() actor: Actor,
    @Body(new ZodValidationPipe(connectionCreateSchema)) body: ConnectionCreate,
  ): Promise<ConnectionView> {
    return this.connections.create(actor, body);
  }

  @AdminOnly()
  @Patch('connections/:id')
  update(
    @CurrentMember() actor: Actor,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(connectionUpdateSchema)) body: ConnectionUpdate,
  ): Promise<ConnectionView> {
    return this.connections.update(actor, id, body);
  }

  @AdminOnly()
  @Delete('connections/:id')
  remove(@CurrentMember() actor: Actor, @Param('id') id: string): Promise<ConnectionView> {
    return this.connections.remove(actor, id);
  }

  @AdminOnly()
  @HttpCode(200)
  @Post('connections/:id/test')
  test(@CurrentMember() actor: Actor, @Param('id') id: string): Promise<ConnectionView> {
    return this.connections.test(actor, id);
  }
}
