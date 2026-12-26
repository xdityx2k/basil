// Every setting comes from the environment. .env.example explains each one.
import path from 'node:path';

export type Config = ReturnType<typeof readConfig>;

export function readConfig(env: Record<string, string | undefined> = process.env) {
  return {
    port: Number(env.PORT || 3000),
    host: env.HOST || '0.0.0.0',
    dataDir: path.resolve(env.DATA_DIR || './data'),
    databaseUrl: env.DATABASE_URL || '',
    publicUrl: (env.PUBLIC_URL || '').replace(/\/+$/, ''),
    trustProxy: env.TRUST_PROXY === '1',
    figmaToken: env.FIGMA_TOKEN || '',
    figmaPasscode: env.FIGMA_WEBHOOK_PASSCODE || '',
    figmaMinutes: Math.max(1, Number(env.FIGMA_POLL_MINUTES || 3)),
    figmaApi: env.FIGMA_API || 'https://api.figma.com',
    whatsappSecret: env.WHATSAPP_APP_SECRET || '',
    whatsappVerify: env.WHATSAPP_VERIFY_TOKEN || '',
    whatsappFrom: (env.WHATSAPP_ALLOWED_NUMBERS || '')
      .split(',')
      .map((x) => x.replace(/\D/g, ''))
      .filter(Boolean),
    tomatoUrl: env.TOMATO_WEBHOOK_URL || '',
    tomatoSecret: env.TOMATO_SECRET || '',
    spotifyId: env.SPOTIFY_CLIENT_ID || '',
    spotifySecret: env.SPOTIFY_CLIENT_SECRET || '',
    spotifyAccounts: env.SPOTIFY_ACCOUNTS || 'https://accounts.spotify.com',
    spotifyApi: env.SPOTIFY_API || 'https://api.spotify.com/v1',
    weatherContact: env.WEATHER_CONTACT || '',
    weatherApi: env.WEATHER_API || 'https://api.met.no/weatherapi/locationforecast/2.0/compact',
    /** Keep the database in memory. Used by the tests. */
    memory: env.BASIL_MEMORY === '1',
    quiet: env.BASIL_QUIET === '1',
  };
}
