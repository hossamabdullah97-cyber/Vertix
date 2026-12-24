import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service';
import { pictures } from '../uploads/pictures';
import { Public } from '../auth/decorators/public.decorator';

/**
 * Which build is answering: the commit, from dist/build-info.json, which the
 * Hostinger build writes (scripts/hostinger/build.mjs). Lets a deploy be
 * watched: the moment the new commit answers, and any gap before it.
 */
function buildVersion(): string | null {
  try {
    const info = JSON.parse(readFileSync(join(__dirname, '..', 'build-info.json'), 'utf8')) as { commit?: unknown };
    return typeof info.commit === 'string' ? info.commit : null;
  } catch {
    return null;
  }
}
const VERSION = buildVersion();

@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * "This process is up", without touching the database: what the website
   * pings every few minutes so the host does not put the API to sleep
   * (scripts/hostinger/keep-awake.cjs). The database (Neon) still sleeps
   * when nothing else asks it anything.
   */
  @Public()
  @Get('live')
  live() {
    return { status: 'ok', version: VERSION, uptime: process.uptime() };
  }

  @Public()
  @Get()
  async check() {
    let db = 'down';
    try {
      await this.prisma.client.$queryRaw`SELECT 1`;
      db = 'up';
    } catch {
      db = 'down';
    }
    return {
      status: db === 'up' ? 'ok' : 'degraded',
      db,
      // Whether migrations can be applied where this runs, once looked at (scripts/hostinger/api.js).
      migrations: (globalThis as { vertexMigrations?: string }).vertexMigrations,
      // How pictures are cut where this runs (src/uploads/pictures.ts).
      pictures: (await pictures()).is,
      version: VERSION,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  }
}
