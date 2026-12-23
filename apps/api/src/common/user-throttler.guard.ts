import { Injectable, type ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { JwtService } from '@nestjs/jwt';

const jwt = new JwtService({});

type CardRequest = { params?: { slug?: string }; query?: { code?: unknown } };
const codeTried = (req: CardRequest) => !!req.params?.slug && !!req.query?.code;

/**
 * Limits for reading a public card. The website draws every card page, so
 * the API sees all of the platform's visitors as one address (the website's):
 * the general limit of 600 a minute would be 10 cards a second for everyone
 * together. A card is a cheap read, so this allows what one server can draw;
 * guessing a passcode stays slow.
 */
export const PUBLIC_CARD_LIMIT = {
  default: { ttl: 60_000, limit: (ctx: ExecutionContext) => (codeTried(ctx.switchToHttp().getRequest()) ? 120 : 12_000) },
};

/**
 * Rate limits counted per person once they are signed in, and per address
 * before that. Many people share one address (an office, a mobile network's
 * shared IPs), so counting by address alone lets one colleague use up
 * another's allowance. The session token is verified, not just read, so a
 * made-up one cannot dodge the address limit.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, any>): Promise<string> {
    // Tries at a card's passcode are counted for that card, whoever makes them:
    // the website asks on its visitors' behalf, all from its own address.
    if (codeTried(req)) return `code:${req.params.slug}`;
    const header = req.headers?.authorization as string | undefined;
    const secret = process.env.JWT_SECRET;
    if (header?.startsWith('Bearer ') && secret) {
      try {
        const claims = jwt.verify<{ sub?: string }>(header.slice(7), { secret });
        if (claims.sub) return `user:${claims.sub}`;
      } catch {
        // Expired or not a session token: counted by address.
      }
    }
    return super.getTracker(req);
  }
}
