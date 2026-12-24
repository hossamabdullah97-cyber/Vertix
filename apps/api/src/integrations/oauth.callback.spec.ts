import { IntegrationsController } from './integrations.controller';
import { OAuthService } from './oauth.service';
import { signState } from './oauth-state';

/** Where the browser is sent once a provider has answered. */
describe('coming back from a provider', () => {
  const SECRET = 'oauth_state_secret_at_least_16_chars';
  const env: Record<string, string> = { APP_PUBLIC_URL: 'https://app.example.com', JWT_SECRET: SECRET };
  const config = { get: (k: string, or?: string) => env[k] ?? or, getOrThrow: (k: string) => env[k] };
  const oauth = Object.create(OAuthService.prototype) as OAuthService;
  Object.assign(oauth, { config });
  const handled = jest.fn(async () => ({ provider: 'hubspot', orgId: 'org1', returnTo: undefined }));
  oauth.handleCallback = handled as never;
  const Any = IntegrationsController as unknown as new (...a: unknown[]) => IntegrationsController;
  const controller = Object.assign(Object.create(Any.prototype), { oauth, config }) as IntegrationsController;
  const state = (app?: true) => signState({ orgId: 'org1', userId: 'u1', provider: 'hubspot', nonce: 'n', exp: Math.floor(Date.now() / 1000) + 600, ...(app ? { app } : {}) }, SECRET);
  const go = async (code: string, token: string, error = '') => {
    const redirect = jest.fn();
    await controller.callback(code, token, error, { redirect } as never);
    return redirect.mock.calls[0]![0] as string;
  };

  it('goes to the app when it was started there, and to the website otherwise', async () => {
    expect(await go('c', state(true))).toBe('vertexconnect://company/integrations?connected=hubspot');
    expect(await go('c', state())).toMatch(/^https:\/\/app\.example\.com\/integrations\?connected=hubspot/);
  });

  it('says there what went wrong', async () => {
    expect(await go('', state(true), 'access_denied')).toBe('vertexconnect://company/integrations?error=access_denied');
    handled.mockRejectedValueOnce(new Error('Token exchange failed'));
    expect(await go('c', state(true))).toBe('vertexconnect://company/integrations?error=Token%20exchange%20failed');
  });

  it('takes a state that is not ours for nothing', async () => {
    expect(await go('', `${state(true)}x`, 'access_denied')).toBe('https://app.example.com/integrations?error=access_denied');
  });
});
