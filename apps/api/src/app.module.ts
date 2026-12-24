import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthGuard } from './auth/auth.guard';
import { AuthModule } from './auth/auth.module';
import { TeamGuard } from './auth/team.guard';
import { BoardModule } from './board/board.module';
import { CommonModule } from './common/common.module';
import { ErrorFilter } from './common/error.filter';
import { RateLimitGuard } from './common/rate-limit.guard';
import { ENV, type Env } from './config/env';
import { EnvModule } from './config/env.module';
import { DeployReaderModule } from './deploy-reader/deploy-reader.module';
import { MergeReleaseModule } from './merge-release/merge-release.module';
import { EnvironmentsModule } from './environments/environments.module';
import { EventsModule } from './events/events.module';
import { HistoryModule } from './history/history.module';
import { HealthModule } from './health/health.module';
import { JoinModule } from './join/join.module';
import { MeModule } from './me/me.module';
import { ConnectionsModule } from './connections/connections.module';
import { MembersModule } from './members/members.module';
import { PipelineNoticeModule } from './pipeline-notice/pipeline-notice.module';
import { PrismaModule } from './prisma/prisma.module';
import { RefreshModule } from './refresh/refresh.module';
import { ImportModule } from './import/import.module';
import { ProjectServicesModule } from './project-services/project-services.module';
import { ProjectsModule } from './projects/projects.module';
import { RulesModule } from './rules/rules.module';
import { TeamModule } from './team/team.module';
import { TicketsModule } from './tickets/tickets.module';

@Module({
  imports: [
    EnvModule,
    CommonModule,
    PrismaModule,
    ThrottlerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => [{ ttl: 60_000, limit: env.RATE_LIMIT_PER_MINUTE }],
    }),
    AuthModule,
    HealthModule,
    MeModule,
    TeamModule,
    JoinModule,
    ProjectsModule,
    ConnectionsModule,
    TicketsModule,
    MembersModule,
    EventsModule,
    HistoryModule,
    ProjectServicesModule,
    ImportModule,
    EnvironmentsModule,
    RulesModule,
    DeployReaderModule,
    MergeReleaseModule,
    RefreshModule,
    PipelineNoticeModule,
    BoardModule,
  ],
  providers: [
    // Registrado como provider, o filtro vale para a API inteira, inclusive nos testes.
    { provide: APP_FILTER, useClass: ErrorFilter },
    // Guards globais, executados nesta ordem. Por isso ficam juntos, no mesmo módulo.
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: TeamGuard },
  ],
})
export class AppModule {}
