import { Module } from '@nestjs/common';
import { AdaptersModule } from '../adapters/adapters.module';
import { ProjectsModule } from '../projects/projects.module';
import { RulesController } from './rules.controller';
import { RulesService } from './rules.service';

@Module({
  imports: [ProjectsModule, AdaptersModule],
  controllers: [RulesController],
  providers: [RulesService],
})
export class RulesModule {}
