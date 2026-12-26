// The address agents connect to: MCP over plain HTTP, one JSON answer for each request. Each agent sees only the tools it is allowed to use.
import crypto from 'node:crypto';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const STAGES = ['brief', 'explore', 'feedback', 'refine', 'done'];
const text = { type: 'string' };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
export const PERMS = ['read', 'create', 'feedback', 'move'];

export function mcp(db, people) {
  const { docs } = db, now = () => new Date().toISOString(), nid = (p) => p + crypto.randomBytes(7).toString('hex');
  const name = (who) => people().find((p) => p.id === who)?.name || who;
  const find = (v) => { const s = String(v || '').toLowerCase(), t = docs.all('tickets').find((x) => x.id === s || x.no?.toLowerCase() === s); if (!t) throw new Error(`There is no ticket ${v}. Use list_tickets to find it.`); return t; };
  const rounds = (t) => docs.all('rounds').filter((r) => r.t === t.id).sort((a, b) => (a.at < b.at ? -1 : 1));
  const tagNames = (t) => { const all = docs.all('tags'); return (t.tags || []).map((i) => all.find((x) => x.id === i)?.name).filter(Boolean); };
  const brief = (t) => ({ ticket: t.no, title: t.title, stage: t.stage, designer: name(t.who), tags: tagNames(t), rounds: rounds(t).length, tomato: t.tom || undefined });
  const has = (s, ...v) => !s || v.join(' ').toLowerCase().includes(String(s).toLowerCase());
  const need = (v, what, max) => { const s = String(v ?? '').trim(); if (!s) throw new Error(`${what} is needed.`); return s.slice(0, max); };

  const TOOLS = [
    { name: 'list_tickets', perm: 'read', description: 'List design tickets, newest first. Filter by stage, by tag or by words in the title.', inputSchema: obj({ stage: { type: 'string', enum: STAGES }, tag: text, query: text }),
      run: (a) => docs.all('tickets').filter((t) => (!a.stage || t.stage === a.stage) && has(a.query, t.title, t.no) && (!a.tag || tagNames(t).some((n) => n.toLowerCase() === a.tag.toLowerCase()))).sort((x, y) => (x.at < y.at ? 1 : -1)).slice(0, 100).map(brief) },
    { name: 'get_ticket', perm: 'read', description: 'Read one ticket with its brief, every feedback round, what people said, what changed, and each decision with its reason.', inputSchema: obj({ ticket: { ...text, description: 'Such as DSN-24' } }, ['ticket']),
      run: (a) => { const t = find(a.ticket), fb = docs.all('feedback'); return { ...brief(t), brief: t.brief || '', before_hand_off: t.open || [], rounds: rounds(t).map((r, i) => ({ round: i + 1, title: r.title, shows: r.what || '', at: r.at, status: r.status || undefined, figma: r.figma || undefined, decision: r.dec || undefined, why: r.why || undefined, feedback: fb.filter((f) => f.r === r.id).map((f) => ({ from: name(f.who), source: f.src, text: f.text, outcome: f.ok === true ? 'changed' : f.ok === false ? 'kept' : 'to decide', note: f.did || undefined })) })) }; } },
    { name: 'list_decisions', perm: 'read', description: 'List design decisions and why each was made, newest first. Useful before proposing a direction.', inputSchema: obj({ query: text }),
      run: (a) => { const ts = new Map(docs.all('tickets').map((t) => [t.id, t])); return docs.all('rounds').filter((r) => r.dec && ts.has(r.t) && has(a.query, r.dec, r.why, ts.get(r.t).title)).sort((x, y) => (x.at < y.at ? 1 : -1)).slice(0, 100).map((r) => ({ decision: r.dec, why: r.why || '', ticket: ts.get(r.t).no, title: ts.get(r.t).title, at: r.at })); } },
    { name: 'create_ticket', perm: 'create', description: 'Create a design ticket. New tags are made when they do not exist yet.', inputSchema: obj({ title: text, brief: text, tags: { type: 'array', items: text }, designer: { ...text, description: 'A person’s name. Leave out if unsure.' } }, ['title']),
      run: (a, me) => {
        const tags = (Array.isArray(a.tags) ? a.tags : []).slice(0, 10).map((n) => { const s = need(n, 'A tag', 60), old = docs.all('tags').find((x) => x.name.toLowerCase() === s.toLowerCase()); return (old || docs.save('tags', nid('t'), { name: s, c: 0 })).id; });
        const who = people().find((p) => !p.off && a.designer && p.name.toLowerCase().startsWith(String(a.designer).toLowerCase()))?.id || me.name, id = nid('dsn-');
        return brief(docs.save('tickets', id, { no: docs.ticketNo('', id), title: need(a.title, 'A title', 300), brief: String(a.brief || ''), tags, who, stage: 'brief', tom: '', open: [], at: now(), by: me.name }));
      } },
    { name: 'add_feedback', perm: 'feedback', description: 'Add feedback to the latest round of a ticket.', inputSchema: obj({ ticket: text, text }, ['ticket', 'text']),
      run: (a, me) => { const t = find(a.ticket), said = need(a.text, 'The feedback', 10000), r = rounds(t).pop() || docs.save('rounds', nid('r'), { t: t.id, title: 'Round 1', what: '', img: '', at: now(), by: me.name }); docs.save('feedback', nid('f'), { t: t.id, r: r.id, who: me.name, src: 'Agent', text: said, ok: null, did: '', at: now() }); return { added: true, ticket: t.no, round: rounds(t).length }; } },
    { name: 'move_ticket', perm: 'move', description: 'Move a ticket to another stage.', inputSchema: obj({ ticket: text, stage: { type: 'string', enum: STAGES } }, ['ticket', 'stage']),
      run: (a) => { const t = find(a.ticket); if (!STAGES.includes(a.stage)) throw new Error('Use one of: ' + STAGES.join(', ')); return brief(docs.save('tickets', t.id, { ...t, stage: a.stage })); } },
  ];

  return (agent, m) => {
    const ok = (result) => ({ jsonrpc: '2.0', id: m.id, result }), bad = (code, message) => ({ jsonrpc: '2.0', id: m?.id ?? null, error: { code, message } });
    if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return bad(-32600, 'Not a JSON-RPC request.');
    if (m.id === undefined) return null;
    const mine = TOOLS.filter((t) => agent.perms.includes(t.perm));
    if (m.method === 'initialize') return ok({ protocolVersion: VERSIONS.includes(m.params?.protocolVersion) ? m.params.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'basil', version: '2.0.0' }, instructions: 'Basil holds a design team’s tickets, feedback rounds and decisions. Read past decisions before suggesting a direction.' });
    if (m.method === 'ping') return ok({});
    if (m.method === 'tools/list') return ok({ tools: mine.map(({ name: n, description, inputSchema, perm }) => ({ name: n, description, inputSchema, annotations: { readOnlyHint: perm === 'read', destructiveHint: false, openWorldHint: false } })) });
    if (m.method === 'tools/call') {
      const t = mine.find((x) => x.name === m.params?.name);
      if (!t) return bad(-32602, 'That tool doesn’t exist, or this agent isn’t allowed to use it.');
      try { return ok({ content: [{ type: 'text', text: JSON.stringify(t.run(m.params.arguments || {}, agent), null, 1) }] }); }
      catch (e) { return ok({ isError: true, content: [{ type: 'text', text: e.message }] }); }
    }
    return bad(-32601, 'Unknown method.');
  };
}
