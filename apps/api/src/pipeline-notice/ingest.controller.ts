import type { DeployNoticeResult } from '@env/shared';
import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { Public } from '../auth/decorators';
import { IngestService } from './ingest.service';

// Rota sem sessão: quem autentica é o token de ingestão, conferido no serviço antes de olhar o
// corpo. O corpo chega cru e só é validado depois disso.
@Controller('ingest')
export class IngestController {
  constructor(private readonly ingest: IngestService) {}

  // 202: o aviso foi recebido e guardado; nada mais acontece com ele por enquanto.
  @Public()
  @HttpCode(202)
  @Post('deploys')
  deploys(
    @Headers('authorization') authorization: string | undefined,
    @Body() body: unknown,
  ): Promise<DeployNoticeResult> {
    return this.ingest.receive(authorization, body);
  }
}
