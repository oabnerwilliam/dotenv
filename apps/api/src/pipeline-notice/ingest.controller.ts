import { type DeployNoticeResult, PROJECT_ID_HEADER } from '@env/shared';
import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { Public } from '../auth/decorators';
import { IngestService } from './ingest.service';

// Rota sem sessão: quem autentica é o token de ingestão ou a identidade do job (com o projeto no
// cabeçalho `X-Project-Id`, que só se dispensa para um repositório já confirmado), conferidos no
// serviço antes de olhar o corpo. O corpo chega cru e só
// é validado depois disso.
@Controller('ingest')
export class IngestController {
  constructor(private readonly ingest: IngestService) {}

  // 202: o aviso foi recebido e guardado; nada mais acontece com ele por enquanto.
  @Public()
  @HttpCode(202)
  @Post('deploys')
  deploys(
    @Headers('authorization') authorization: string | undefined,
    @Headers(PROJECT_ID_HEADER) projectId: string | undefined,
    @Body() body: unknown,
  ): Promise<DeployNoticeResult> {
    return this.ingest.receive(authorization, projectId, body);
  }
}
