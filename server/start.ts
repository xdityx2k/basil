import fs from 'node:fs';
import { createApp } from './app.ts';
import { readConfig } from './config.ts';
import { fillDemo } from './demo.ts';

if (fs.existsSync('.env')) process.loadEnvFile('.env');
const cfg = readConfig();
const basil = await createApp(cfg);
if (process.argv.includes('--demo')) await fillDemo(basil.store);
await basil.app.listen({ port: cfg.port, host: cfg.host });
console.log(`Basil is running at ${cfg.publicUrl || `http://localhost:${cfg.port}`}`);

for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => void basil.app.close().then(() => process.exit(0)));
