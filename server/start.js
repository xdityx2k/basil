import fs from 'node:fs';
import { readConfig } from './config.js';
import { createApp } from './app.js';
import { fillDemo } from './demo.js';

if (fs.existsSync('.env')) process.loadEnvFile('.env');
const cfg = readConfig(), app = createApp(cfg);
if (process.argv.includes('--demo')) fillDemo(app);
app.server.listen(cfg.port, cfg.host, () => console.log(`Basil is running at ${cfg.publicUrl || `http://localhost:${cfg.port}`}`));
const stop = () => app.close().then(() => process.exit(0));
process.on('SIGTERM', stop); process.on('SIGINT', stop);
