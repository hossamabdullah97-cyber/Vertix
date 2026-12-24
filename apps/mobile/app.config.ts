import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json, plus what depends on where the app is built for (EAS sets these
 * per build profile, eas.json):
 * - EXPO_PUBLIC_WEB_URL: the website whose links open the app (iOS Universal
 *   Links, Android App Links), checked against its /.well-known/ files.
 * - EAS_PROJECT_ID: the Expo project, which push notifications are sent for
 *   (else app.json's extra.eas.projectId).
 * - GOOGLE_SERVICES_JSON: the Firebase project's google-services.json (an EAS
 *   file variable), which Android needs to receive them.
 * - SMALL_APK: an install file a third of the size: "1" for phones alone, or the one
 *   processor named ("x86_64", a virtual phone).
 */

// The signed-in pages the app opens itself; the website lists the same
// (apps/web/lib/vertexAppLinks.ts). Never /c/ or /t/: those are for visitors.
const APP_PATHS = ['/dashboard', '/leads', '/notifications', '/invitations', '/cards'];

export default ({ config }: ConfigContext): ExpoConfig => {
  const web = process.env.EXPO_PUBLIC_WEB_URL ?? '';
  const host = /^https:\/\//.test(web) ? new URL(web).host : null;
  const projectId =
    process.env.EAS_PROJECT_ID ??
    (config.extra?.eas as { projectId?: string } | undefined)?.projectId;
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;

  return {
    ...(config as ExpoConfig),
    plugins: [
      ...(config.plugins ?? []),
      // A file to install by hand (eas.json "phone"): only what phones run on, packed. An emulator needs the whole one.
      ...(process.env.SMALL_APK ? [['expo-build-properties', { android: { buildArchs: process.env.SMALL_APK === '1' ? ['arm64-v8a', 'armeabi-v7a'] : [process.env.SMALL_APK], useLegacyPackaging: true } }] as [string, unknown]] : []),
    ],
    ios: {
      ...config.ios,
      ...(host ? { associatedDomains: [`applinks:${host}`, `webcredentials:${host}`] } : {}),
    },
    android: {
      ...config.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
      ...(host
        ? {
            intentFilters: [
              {
                action: 'VIEW',
                autoVerify: true,
                data: APP_PATHS.map((pathPrefix) => ({ scheme: 'https', host, pathPrefix })),
                category: ['BROWSABLE', 'DEFAULT'],
              },
            ],
          }
        : {}),
    },
    extra: {
      ...config.extra,
      ...(projectId ? { eas: { projectId } } : {}),
    },
    // Fixes reach phones without a store review (eas update), for builds of
    // the same version (runtimeVersion); a new version needs a new build.
    updates: projectId
      ? {
          url: `https://u.expo.dev/${projectId}`,
          checkAutomatically: 'ON_LOAD',
          fallbackToCacheTimeout: 0,
        }
      : { enabled: false },
  };
};
