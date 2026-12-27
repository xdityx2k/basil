// Accounts, sessions, invites and roles. Passwords are kept as scrypt hashes; session, invite and agent tokens only as SHA-256 hashes.
import crypto from 'node:crypto';
import { FULL, faceOf, readAccess, teamOf, type Access, type Actor, type Person, type TeamId } from '../shared/model.ts';
import { Problem, type Db, type Sql } from './db.ts';

export interface User {
  id: string;
  name: string;
  email: string;
  password: string;
  role: 'admin' | 'user';
  color: string;
  face: string | null;
  off: boolean;
  team: TeamId;
  /** null for accounts made before version 5, which could always do everything. */
  access: Access | null;
}
type Body = Record<string, unknown>;
type LinkKind = 'invite' | 'reset';

const COLORS = ['#c9dbf2', '#f3d5c8', '#cfe5cf', '#e1d5f2', '#f1dfb4', '#c8e4e3', '#f0cfdb'];
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export const newToken = () => crypto.randomBytes(32).toString('base64url');
export const hashToken = (t: unknown) => crypto.createHash('sha256').update(String(t)).digest('hex');

const scrypt = (pw: string, salt: Buffer) =>
  new Promise<Buffer>((ok, no) => crypto.scrypt(pw, salt, 32, COST, (e, key) => (e ? no(e) : ok(key))));
async function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${(await scrypt(pw, salt)).toString('hex')}`;
}
async function checkPassword(pw: string, stored: string) {
  const [salt = '', hash = ''] = stored.split(':');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), await scrypt(pw, Buffer.from(salt, 'hex')));
}
const NOBODY = `${'00'.repeat(16)}:${'00'.repeat(32)}`;

function goodName(v: unknown) {
  const name = String(v ?? '')
    .replaceAll('\0', '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  if (!name) throw new Problem(400, 'Add your name.');
  return name;
}
function goodEmail(v: unknown) {
  const email = String(v ?? '')
    .trim()
    .toLowerCase();
  if (!/^[^\s@\0]+@[^\s@\0]+\.[^\s@\0]+$/.test(email) || email.length > 200)
    throw new Problem(400, 'That email address doesn’t look right.');
  return email;
}
function goodPassword(v: unknown) {
  if (typeof v !== 'string' || v.length < 10 || v.length > 200) throw new Problem(400, 'Use a password with 10 characters or more.');
  return v;
}
export const actorOf = (u: User): Actor => ({ id: u.id, admin: u.role === 'admin', access: u.access ? readAccess(u.access) : FULL });
export const publicView = (u: User): Person => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  color: u.color,
  face: faceOf(u.face),
  off: u.off,
  team: teamOf(u.team).id,
  access: actorOf(u).access,
});
/** A team and access chosen by a super admin, for one person or for whoever uses an invite. */
const readGives = (b: Body) => ({ team: teamOf(String(b.team)).id, access: readAccess(b.access ?? FULL) });

export type Accounts = ReturnType<typeof accounts>;
export function accounts(db: Db) {
  const tries = new Map<string, number[]>();

  const userById = async (id: string, sql: Sql = db) => (await sql.query<User>('SELECT * FROM users WHERE id = $1', [id]))[0];
  const count = async (sql: Sql = db): Promise<number> => (await sql.query('SELECT count(*)::int AS n FROM users'))[0]!.n;

  async function findLink(sql: Sql, kind: LinkKind, token: unknown) {
    const [link] = await sql.query('SELECT * FROM links WHERE hash = $1 AND kind = $2 AND expires > now()', [hashToken(token ?? ''), kind]);
    if (!link) throw new Problem(400, 'This link has expired or was already used. Ask a super admin for a new one.');
    return link;
  }
  async function makeLink(kind: LinkKind, userId: string | null, days: number, gives: object | null = null) {
    const token = newToken();
    await db.query('DELETE FROM links WHERE expires < now()');
    await db.query('INSERT INTO links (hash, kind, user_id, expires, gives) VALUES ($1, $2, $3, now() + make_interval(days => $4), $5)', [
      hashToken(token),
      kind,
      userId,
      days,
      gives && JSON.stringify(gives),
    ]);
    return token;
  }
  async function create(sql: Sql, name: string, email: string, password: string, role: User['role'], gives: Body = {}) {
    if ((await sql.query('SELECT 1 FROM users WHERE email = $1', [email])).length)
      throw new Problem(400, 'There’s already an account with that email. Sign in instead.');
    const color = COLORS[(await count(sql)) % COLORS.length];
    const { team, access } = readGives(gives);
    const [u] = await sql.query<User>(
      'INSERT INTO users (id, name, email, password, role, color, team, access) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
      [`u_${crypto.randomBytes(8).toString('hex')}`, name, email, password, role, color, team, JSON.stringify(access)],
    );
    return u!;
  }
  /** Ten wrong tries in fifteen minutes, then a pause. */
  function slowDown(key: string) {
    const now = Date.now();
    const recent = (tries.get(key) ?? []).filter((t) => now - t < 15 * 60_000);
    if (recent.length >= 10) throw new Problem(429, 'Too many tries. Wait fifteen minutes, then try again.');
    tries.set(key, [...recent, now]);
    if (tries.size > 5000) tries.delete(tries.keys().next().value!);
  }

  return {
    count,
    userById,
    people: async () => (await db.query<User>('SELECT * FROM users ORDER BY at')).map(publicView),

    async startSession(userId: string) {
      const token = newToken();
      await db.query('DELETE FROM sessions WHERE expires < now()');
      await db.query("INSERT INTO sessions (hash, user_id, expires) VALUES ($1, $2, now() + interval '30 days')", [
        hashToken(token),
        userId,
      ]);
      return token;
    },
    async session(token?: string) {
      if (!token) return null;
      const [u] = await db.query<User>(
        'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = $1 AND s.expires > now() AND NOT u.off',
        [hashToken(token)],
      );
      return u ?? null;
    },
    endSession: (token?: string) => db.query('DELETE FROM sessions WHERE hash = $1', [hashToken(token)]),

    /** The very first account. It becomes the super admin. */
    async setup(b: Body) {
      const name = goodName(b.name);
      const email = goodEmail(b.email);
      const hash = await hashPassword(goodPassword(b.password));
      return db.tx(async (sql) => {
        if (await count(sql)) throw new Problem(403, 'Basil already has a super admin. Ask them for an invite.');
        return create(sql, name, email, hash, 'admin');
      });
    },
    async join(b: Body) {
      await findLink(db, 'invite', b.token);
      const name = goodName(b.name);
      const email = goodEmail(b.email);
      const hash = await hashPassword(goodPassword(b.password));
      return db.tx(async (sql) => {
        const link = await findLink(sql, 'invite', b.token);
        const u = await create(sql, name, email, hash, 'user', link.gives ?? {});
        await sql.query('DELETE FROM links WHERE hash = $1', [link.hash]);
        return u;
      });
    },
    async login(b: Body, ip: string) {
      const email = String(b.email ?? '')
        .replaceAll('\0', '')
        .trim()
        .toLowerCase()
        .slice(0, 200);
      const keys = [`e:${email}`, `i:${ip}:${email}`];
      keys.forEach(slowDown);
      const [u] = await db.query<User>('SELECT * FROM users WHERE email = $1', [email]);
      const ok = await checkPassword(String(b.password ?? '').slice(0, 200), u?.password ?? NOBODY);
      if (!u || !ok) throw new Problem(401, 'That email and password don’t match.');
      if (u.off) throw new Problem(403, 'This account has no access. Ask a super admin.');
      keys.forEach((k) => tries.delete(k));
      return u;
    },
    invite: (b: Body) => makeLink('invite', null, 7, readGives(b)),
    async resetLink(id: string) {
      if (!(await userById(id))) throw new Problem(404, 'That person isn’t here any more.');
      return makeLink('reset', id, 1);
    },
    async reset(b: Body) {
      await findLink(db, 'reset', b.token);
      const hash = await hashPassword(goodPassword(b.password));
      return db.tx(async (sql) => {
        const link = await findLink(sql, 'reset', b.token);
        await sql.query('DELETE FROM links WHERE hash = $1', [link.hash]);
        await sql.query('UPDATE users SET password = $1 WHERE id = $2', [hash, link.user_id]);
        await sql.query('DELETE FROM sessions WHERE user_id = $1', [link.user_id]);
        return (await userById(link.user_id, sql))!;
      });
    },
    async changePassword(u: User, b: Body) {
      slowDown(`p:${u.id}`);
      if (!(await checkPassword(String(b.old ?? '').slice(0, 200), u.password)))
        throw new Problem(400, 'Your current password isn’t right.');
      await db.query('UPDATE users SET password = $1 WHERE id = $2', [await hashPassword(goodPassword(b.next)), u.id]);
      await db.query('DELETE FROM sessions WHERE user_id = $1', [u.id]);
      tries.delete(`p:${u.id}`);
    },
    rename: (u: User, name: unknown) => db.query('UPDATE users SET name = $1 WHERE id = $2', [goodName(name), u.id]),
    setFace: (u: User, face: unknown) => db.query('UPDATE users SET face = $1 WHERE id = $2', [faceOf(face) ?? null, u.id]),
    setPerson: (id: string, c: Body) =>
      db.tx(async (sql) => {
        const u = await userById(id, sql);
        if (!u) throw new Problem(404, 'That person isn’t here any more.');
        const role = c.role === 'admin' || c.role === 'user' ? c.role : u.role;
        const off = typeof c.off === 'boolean' ? c.off : u.off;
        const [others] = await sql.query("SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND NOT off AND id <> $1", [id]);
        if (!others!.n && u.role === 'admin' && !u.off && (role !== 'admin' || off))
          throw new Problem(400, 'Basil needs at least one super admin.');
        const { team, access } = readGives({ team: c.team ?? u.team, access: c.access ?? u.access });
        await sql.query('UPDATE users SET role = $1, off = $2, team = $3, access = $4 WHERE id = $5', [
          role,
          off,
          team,
          JSON.stringify(access),
          id,
        ]);
        if (off) await sql.query('DELETE FROM sessions WHERE user_id = $1', [id]);
      }),
  };
}
