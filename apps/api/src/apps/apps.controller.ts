import { Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import { appControlSchema, appNewsSchema, appOpenSchema, type AppControlInput, type AppNewsInput, type AppOpenInput, type JwtPayload } from '@vertex/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PlatformScope } from '../auth/decorators/platform-scope.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { SuperAdminGuard } from '../auth/guards/super-admin.guard';
import { SessionsService } from '../auth/sessions.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AppsService } from './apps.service';

const jwt = new JwtService({});

/** What the phone app asks as it opens, signed in or not. */
@Controller('app')
export class AppsController {
  constructor(
    private readonly apps: AppsService,
    private readonly sessions: SessionsService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Whose phone it is, by a sign-in that still stands (the app opens with a
   * token that has often run out since; it is renewed only once it asks for
   * something of theirs). Without one it is a phone all the same.
   */
  private async who(authorization?: string) {
    if (!authorization?.startsWith('Bearer ')) return null;
    try {
      const p = await jwt.verifyAsync<JwtPayload>(authorization.slice(7), { secret: this.config.getOrThrow<string>('JWT_SECRET'), ignoreExpiration: true });
      return p.sid && (await this.sessions.isLive(p.sid)) ? { userId: p.sub, sessionId: p.sid } : null;
    } catch {
      return null;
    }
  }

  @Public()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @HttpCode(200)
  @Post('open')
  async open(@Body(new ZodValidationPipe(appOpenSchema)) body: AppOpenInput, @Headers('authorization') authorization?: string) {
    return this.apps.open(body, await this.who(authorization));
  }

  /** Where /get-app on the website leads. */
  @Public()
  @Get('link')
  link(@Query('on') on?: string, @Query('count') count?: string) {
    return this.apps.link(on === 'ios' || on === 'desktop' ? on : 'android', count === '1');
  }
}

/** The app's phones and people, and what it is told, for the people who run the platform. */
@PlatformScope()
@Controller('admin/apps')
@UseGuards(SuperAdminGuard)
export class AdminAppsController {
  constructor(private readonly apps: AppsService) {}

  @Get()
  view() {
    return this.apps.view();
  }

  @Get('devices')
  devices(@Query('platform') platform?: string, @Query('search') search?: string, @Query('page') page?: string) {
    return this.apps.devices({ platform, search, page: Number(page) });
  }

  @Post('devices/:sessionId/sign-out')
  signOut(@Param('sessionId') sessionId: string, @CurrentUser() actor: JwtPayload) {
    return this.apps.signOut(sessionId, actor.sub);
  }

  /** A notification to everyone with the app. */
  @Post('news')
  @HttpCode(200)
  news(@Body(new ZodValidationPipe(appNewsSchema)) body: AppNewsInput, @CurrentUser() actor: JwtPayload) {
    return this.apps.news(body, actor.sub);
  }

  @Patch(':platform')
  set(@Param('platform') platform: string, @Body(new ZodValidationPipe(appControlSchema)) body: AppControlInput, @CurrentUser() actor: JwtPayload) {
    return this.apps.set(platform, body, actor.sub);
  }
}
