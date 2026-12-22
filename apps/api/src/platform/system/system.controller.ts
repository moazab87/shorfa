import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { type Response } from 'express';
import { schemaRef } from '../openapi/schema-ref.js';
import { HealthService } from './health.service.js';
import {
  type Liveness,
  livenessSchema,
  type Readiness,
  readinessSchema,
} from './health.schemas.js';

/**
 * Probes for the container runtime and the reverse proxy. Served outside `/api/v1`;
 * only `live` is exposed through the proxy (architecture §7.2).
 */
@ApiTags('health')
@Controller('health')
export class SystemController {
  constructor(private readonly health: HealthService) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness: the process is up' })
  @ApiResponse({ status: 200, schema: schemaRef(livenessSchema) })
  live(): Liveness {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness: dependencies reachable' })
  @ApiResponse({ status: 200, schema: schemaRef(readinessSchema) })
  @ApiResponse({ status: 503, schema: schemaRef(readinessSchema) })
  async ready(@Res({ passthrough: true }) res: Response): Promise<Readiness> {
    const result = await this.health.readiness();
    res.status(result.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return result;
  }
}
