import { Controller, Get } from '@nestjs/common';

export interface LivenessResponse {
  status: 'ok';
}

/** Liveness probe. Readiness (database, Redis, storage) is added in slice F2. */
@Controller('health')
export class SystemController {
  @Get('live')
  live(): LivenessResponse {
    return { status: 'ok' };
  }
}
