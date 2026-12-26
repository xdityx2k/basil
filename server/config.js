// Every setting comes from the environment. .env.example explains each one.
import path from 'node:path';

export function readConfig(env = process.env) {
  const dataDir = path.resolve(env.DATA_DIR || './data');
  return {
    port: +(env.PORT || 3000),
    host: env.HOST || '0.0.0.0',
    dataDir,
    publicUrl: (env.PUBLIC_URL || '').replace(/\/+$/, ''),
    trustProxy: env.TRUST_PROXY === '1',
    figmaToken: env.FIGMA_TOKEN || '',
    figmaPasscode: env.FIGMA_WEBHOOK_PASSCODE || '',
    figmaMinutes: Math.max(1, +(env.FIGMA_POLL_MINUTES || 3)),
    figmaApi: env.FIGMA_API || 'https://api.figma.com',
    whatsappSecret: env.WHATSAPP_APP_SECRET || '',
    whatsappVerify: env.WHATSAPP_VERIFY_TOKEN || '',
    whatsappFrom: (env.WHATSAPP_ALLOWED_NUMBERS || '').split(',').map((x) => x.replace(/\D/g, '')).filter(Boolean),
    tomatoUrl: env.TOMATO_WEBHOOK_URL || '',
    tomatoSecret: env.TOMATO_SECRET || '',
  };
}
