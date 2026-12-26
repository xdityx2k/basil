// The Claude artifact version: shared data in the artifact's database, private things in each person's own corner of it.
import { S, SHARED, MINE, receive, emit, now } from './store.js';

const soon = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
const use = (n) => (window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null));

export async function claudeBackend() {
  if (!window.claude?.use) return null;
  const parts = { assets: use('assets'), sample: use('sample'), mcp: use('mcp'), desktop: use('desktop'), user: use('user') };
  const db = await soon(use('db'), 12000);
  if (!db) return null;
  const user = await soon(parts.user, 12000), uid = user ? await user.id().catch(() => null) : null;
  const path = (c, id = '') => (c === 'tasks' ? `data/users/${uid}` : c === 'mynotes' ? `data/users/${uid}/lists/notes` : c) + (id && '/' + id);
  const mine = (c) => MINE.includes(c), skip = (c) => mine(c) && !uid;
  const b = {
    kind: 'claude',
    set: (c, id, d) => (skip(c) ? null : db.doc(path(c, id)).set(d).catch(refused)),
    update: (c, id, d) => (skip(c) ? null : db.doc(path(c, id)).update(d).catch(refused)),
    del: (c, id) => (skip(c) ? null : db.doc(path(c, id)).delete().catch(refused)),
    setConfig: (key, value) => db.doc('config/' + key).set({ value }).catch(refused),
    start() {
      const need = new Set([...SHARED, ...(uid ? MINE : []), 'people', 'members', 'agents']);
      const slow = setTimeout(() => { if (!S.ready) { S.note = 'Still trying to reach your data.'; emit(); } }, 10000);
      const got = (k) => { need.delete(k); if (!need.size && !S.ready) { S.ready = true; S.note = ''; clearTimeout(slow); } emit(); };
      const lost = (k) => () => { S.note = 'Lost touch with your data. Reload to try again.'; got(k); };
      const list = (snap) => snap.docs.map((x) => ({ ...x.data(), id: x.id }));
      const fresh = (snap) => !snap.metadata?.fromCache || !snap.empty;
      [...SHARED, ...(uid ? MINE : [])].forEach((c) => db.collection(path(c)).onSnapshot((s) => { receive(c, list(s)); if (fresh(s)) got(c); }, lost(c)));
      let base = [], members = [], names = {};
      const people = () => {
        const out = base.map((p) => ({ ...p, name: names[p.uid] || p.name, role: p.uid && members.find((m) => m.id === p.uid)?.role }));
        members.forEach((m) => { if (!base.some((p) => p.uid === m.id)) out.push({ id: m.id, uid: m.id, name: names[m.id] || '' }); });
        S.people = out; S.me = out.find((p) => p.uid === uid)?.id || uid || S.me; emit();
      };
      const resolve = async () => { const ids = [...new Set([uid, ...base.map((p) => p.uid), ...members.map((m) => m.id)].filter(Boolean))]; const ps = ids.length && user ? await user.profiles(ids).catch(() => ({})) : {}; ids.forEach((i) => { if (ps[i]?.name) names[i] = ps[i].name; }); people(); };
      db.doc('config/people').onSnapshot((s) => { base = (s.exists && s.data().value) || []; people(); resolve(); got('people'); }, lost('people'));
      db.doc('config/agents').onSnapshot((s) => { if (s.exists) S.agents = s.data().value || {}; got('agents'); }, lost('agents'));
      db.collection('members').onSnapshot((s) => {
        members = list(s); people(); resolve(); got('members');
        if (uid && fresh(s) && !s.metadata?.fromCache && !members.some((m) => m.id === uid)) db.doc('members/' + uid).set({ at: now() }).catch(() => {});
      }, lost('members'));
      if (user) (user.canEdit?.() ?? user.isOwner()).then((v) => { S.admin = !!v; emit(); }).catch(() => {});
    },
  };
  parts.assets.then((a) => { if (a) { b.upload = async (file) => '/_blob/' + (await a.upload(file)).id; emit(); } });
  parts.sample.then((s) => { if (s) { b.ai = (prompt) => s.json(prompt); emit(); } });
  parts.desktop.then(async (d) => { const i = d?.install; if (!i) return; const st = await i.state(); if (st === 'available' || st === 'installed') { b.desktop = { state: st, go: () => (st === 'installed' ? i.open?.() : i.request()) }; emit(); } }).catch(() => {});
  parts.mcp.then((m) => { if (m) { b.figma = (ref, o) => fromFigma(m, b, ref, o); emit(); } });
  return b;
}
function refused(e) {
  if (e?.code === 'invalid_argument' || e?.code === 'permission_denied') e = { friendly: 'You can look around, but you need edit access to change this.' };
  throw e;
}

async function fromFigma(mcp, b, ref, { picture, comments }) {
  const call = async (tool, input) => {
    try { return await mcp.callTool('Figma', tool, input); }
    catch (e) {
      const say = { needs_reauth: 'Your Figma connector needs you to sign in again in Claude’s settings.', server_not_connected: 'Connect Figma in Claude’s settings first, then try again.', denied: 'Basil needs your permission to read from Figma.' }[e?.code];
      throw new Error(say || 'Figma didn’t answer. Check that you can open that frame, then try again.');
    }
  };
  const out = { comments: [] };
  const [shot, talk] = await Promise.all([
    picture ? call('get_screenshot', { fileKey: ref.key, nodeId: ref.node, maxDimension: 4096, enableBase64Response: true }) : null,
    comments ? call('get_comments', { fileKey: ref.key, nodeId: ref.node }) : null,
  ]);
  const read = (r) => { if (r?.structuredContent) return r.structuredContent; for (const c of r?.content || []) if (c.type === 'text') { try { return JSON.parse(c.text); } catch { /* not this one */ } } return {}; };
  const size = shot ? read(shot) : {};
  const pic = shot?.content?.find((c) => c.type === 'image');
  if (pic && b.upload) {
    const bytes = Uint8Array.from(atob(pic.data), (c) => c.charCodeAt(0));
    out.img = await b.upload(new File([bytes], 'frame.png', { type: pic.mimeType || 'image/png' }));
    out.w = size.original_width || size.width; out.h = size.original_height || size.height;
  }
  const w = size.original_width, h = size.original_height, t = talk ? read(talk) : {};
  out.comments = (t.comments || []).map((c) => {
    const at = c.position, on = at?.nodeId === ref.node && w && h;
    return { id: String(c.id), re: c.parentId ? String(c.parentId) : '', who: t.users?.[c.userId]?.handle || 'Someone in Figma', text: String(c.message || ''), at: c.createdAt || now(),
      ...(on && { x: Math.min(100, Math.max(0, (at.x / w) * 100)), y: Math.min(100, Math.max(0, (at.y / h) * 100)) }) };
  }).filter((c) => c.text);
  return out;
}
