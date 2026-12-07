import { Module } from '@nestjs/common';
import { EnvironmentsModule } from '../environments/environments.module';
import { ProjectsModule } from '../projects/projects.module';
import { BoardController } from './board.controller';
import { BoardService } from './board.service';

@Module({
  imports: [ProjectsModule, EnvironmentsModule],
  controllers: [BoardController],
  providers: [BoardService],
})
export class BoardModule {}
