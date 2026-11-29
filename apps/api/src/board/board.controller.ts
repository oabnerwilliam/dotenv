import type { Board } from '@env/shared';
import { Controller, Get, Param } from '@nestjs/common';
import { CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { BoardService } from './board.service';

// Admins e membros: o `TeamGuard` global já exige token e equipe. A equipe vem só do
// `@CurrentMember()`, nunca da URL.
@Controller('projects/:project/board')
export class BoardController {
  constructor(private readonly board: BoardService) {}

  @Get()
  get(@CurrentMember() member: Member, @Param('project') project: string): Promise<Board> {
    return this.board.get(member.teamId, project);
  }
}
