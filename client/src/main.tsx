import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { claudeBackend } from './data/claude.ts';
import { sampleBackend } from './data/sample.ts';
import { serverBackend } from './data/server.ts';
import { connectTo } from './data/store.ts';
import './styles/index.css';

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

const backend = (window.claude ? await claudeBackend() : await serverBackend()) ?? sampleBackend();
connectTo(backend);
await backend.start();
