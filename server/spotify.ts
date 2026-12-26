// Spotify, one account for each person. Basil keeps only what it needs to ask again, encrypted, and never sees a password.
import { createCipheriv, createDecipheriv, createHmac, randomBytes, scryptSync } from 'node:crypto';
import type { Config } from './config.ts';
import { Problem, type Db } from './db.ts';
import { same } from './signing.ts';

const SCOPES = 'user-read-currently-playing user-read-playback-state user-modify-playback-state';
const STEPS: Record<string, [method: string, path: string]> = {
  play: ['PUT', 'play'],
  pause: ['PUT', 'pause'],
  next: ['POST', 'next'],
  previous: ['POST', 'previous'],
};
/** The most results a new Spotify app may ask for is 10. */
const RESULTS = 6;
const MINUTES = 60_000;

interface Tokens {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}
interface Item {
  uri: string;
  name: string;
  artists?: { name: string }[];
  show?: { name: string };
  album?: { images?: { url: string; width?: number }[] };
  external_urls?: { spotify?: string };
}
function trackOf(t: Item, playing?: boolean) {
  const pictures = t.album?.images ?? [];
  return {
    uri: t.uri,
    name: t.name,
    by: t.artists?.map((a) => a.name).join(', ') ?? t.show?.name ?? '',
    url: t.external_urls?.spotify,
    cover: (pictures.find((p) => (p.width ?? 0) <= 300) ?? pictures[0])?.url,
    playing,
  };
}

export function spotify(cfg: Config, db: Db) {
  if (!cfg.spotifyId || !cfg.spotifySecret) return null;
  const back = `${cfg.publicUrl || `http://127.0.0.1:${cfg.port}`}/api/spotify/back`;
  const key = scryptSync(cfg.spotifySecret, 'basil-spotify', 32);
  const seal = (text: string) => {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', key, iv);
    return Buffer.concat([iv, c.update(text, 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
  };
  const unseal = (sealed: string) => {
    const b = Buffer.from(sealed, 'base64');
    const d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)).setAuthTag(b.subarray(-16));
    return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8');
  };
  /** Ties the way back to the person who left, for ten minutes. */
  const stateFor = (user: string, until: number) => `${until}.${createHmac('sha256', key).update(`${user}.${until}`).digest('hex')}`;

  const ready = new Map<string, { token: string; until: number }>();
  async function tokens(form: Record<string, string>): Promise<Tokens | null> {
    const r = await fetch(`${cfg.spotifyAccounts}/api/token`, {
      method: 'POST',
      headers: { authorization: `Basic ${Buffer.from(`${cfg.spotifyId}:${cfg.spotifySecret}`).toString('base64')}` },
      body: new URLSearchParams(form),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    if (!r || r.status >= 500) throw new Problem(502, 'Spotify didn’t answer. Try again in a moment.');
    return r.ok ? ((await r.json()) as Tokens) : null;
  }
  async function keep(user: string, t: Tokens) {
    ready.set(user, { token: t.access_token, until: Date.now() + t.expires_in * 1000 - MINUTES });
    if (t.refresh_token)
      await db.query('INSERT INTO spotify (user_id, token) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET token = $2', [
        user,
        seal(t.refresh_token),
      ]);
    return t.access_token;
  }
  const SIGN_IN = () => new Problem(401, 'Connect Spotify again to continue.');
  async function tokenFor(user: string) {
    const now = ready.get(user);
    if (now && Date.now() < now.until) return now.token;
    const [row] = await db.query('SELECT token FROM spotify WHERE user_id = $1', [user]);
    if (!row) throw SIGN_IN();
    const fresh = await tokens({ grant_type: 'refresh_token', refresh_token: unseal(row.token) });
    if (fresh) return keep(user, fresh);
    // They took Basil's access away in Spotify.
    await db.query('DELETE FROM spotify WHERE user_id = $1', [user]);
    throw SIGN_IN();
  }
  async function ask(user: string, method: string, path: string, body?: object) {
    const r = await fetch(cfg.spotifyApi + path, {
      method,
      headers: { authorization: `Bearer ${await tokenFor(user)}`, ...(body && { 'content-type': 'application/json' }) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    if (r?.status === 403) throw new Problem(403, 'Spotify only lets Premium accounts do that from here.');
    if (r?.status === 404) throw new Problem(404, 'Open Spotify on one of your devices first.');
    if (r?.status === 429) throw new Problem(503, 'Spotify is asking for a short pause.');
    if (!r?.ok) throw new Problem(502, 'Spotify didn’t answer. Try again in a moment.');
    const text = await r.text();
    try {
      return JSON.parse(text);
    } catch {
      return null; // Nothing is playing, or there was nothing to say.
    }
  }

  return {
    async state(user: string): Promise<'on' | 'off'> {
      return (await db.query('SELECT 1 FROM spotify WHERE user_id = $1', [user])).length ? 'on' : 'off';
    },
    signIn(user: string) {
      const q = { client_id: cfg.spotifyId, response_type: 'code', redirect_uri: back, scope: SCOPES };
      return `${cfg.spotifyAccounts}/authorize?${new URLSearchParams({ ...q, state: stateFor(user, Date.now() + 10 * MINUTES) })}`;
    },
    /** Back from Spotify. Someone who said no simply comes back. */
    async signedIn(user: string, { code, state = '' }: Record<string, string | undefined>) {
      const until = Number(state.split('.')[0]);
      if (!(until > Date.now()) || !same(state, stateFor(user, until)))
        throw new Problem(400, 'That took too long. Connect Spotify again.');
      if (!code) return;
      const got = await tokens({ grant_type: 'authorization_code', code, redirect_uri: back });
      if (!got) throw new Problem(400, 'Spotify didn’t accept that. Connect it again.');
      await keep(user, got);
    },
    async now(user: string) {
      const d = await ask(user, 'GET', '/me/player/currently-playing?additional_types=track,episode');
      return d?.item ? trackOf(d.item, !!d.is_playing) : null;
    },
    async search(user: string, words: string) {
      const q = words.trim().slice(0, 100);
      if (!q) return [];
      const d = await ask(user, 'GET', `/search?type=track&limit=${RESULTS}&q=${encodeURIComponent(q)}`);
      return ((d?.tracks?.items ?? []) as Item[]).map((t) => trackOf(t));
    },
    async steer(user: string, { what, uri }: Record<string, unknown>) {
      const step = STEPS[String(what)];
      if (!step) throw new Problem(400, 'Spotify can’t do that.');
      const song = what === 'play' && typeof uri === 'string' && /^spotify:track:\w+$/.test(uri) ? { uris: [uri] } : undefined;
      await ask(user, step[0], `/me/player/${step[1]}`, song);
      return { ok: true };
    },
  };
}
