// The address agents connect to: MCP over plain HTTP, one JSON answer for each request. Each agent sees only the tools it is allowed to use.
import crypto from 'node:crypto';
import { HEALTH, movedTo, pickedAt, STAGES, TEAMS, type Person, type StageId, type Ticket } from '../shared/model.ts';
import type { Reader, Store } from './docs.ts';

export const PERMS = ['read', 'create', 'feedback', 'move'] as const;
export type Perm = (typeof PERMS)[number];
export interface Agent {
  name: string;
  perms: Perm[];
}
type Args = Record<string, unknown>;
interface Tool {
  name: string;
  perm: Perm;
  description: string;
  inputSchema: object;
  run: (a: Args, agent: Agent) => Promise<unknown>;
}
interface Request {
  jsonrpc?: string;
  id?: string | number;
  method?: string;
  params?: { name?: string; arguments?: Args; protocolVersion?: string };
}

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const stageIds = STAGES.map((s) => s.id);
const teamIds = TEAMS.map((t) => t.id);
const text = { type: 'string' };
const input = (properties: object, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false });
const newId = (prefix: string) => prefix + crypto.randomBytes(7).toString('hex');
const now = () => new Date().toISOString();
const contains = (query: unknown, ...values: (string | undefined)[]) =>
  !query || values.join(' ').toLowerCase().includes(String(query).toLowerCase());
const byNewest = (a: { at: string }, b: { at: string }) => (a.at < b.at ? 1 : -1);
function need(v: unknown, what: string, max: number) {
  const s = String(v ?? '').trim();
  if (!s) throw new Error(`${what} is needed.`);
  return s.slice(0, max);
}

export function mcp(store: Store, people: () => Promise<Person[]>) {
  async function find(db: Reader, v: unknown) {
    const s = String(v ?? '').toLowerCase();
    const t = (await db.all('tickets')).find((x) => x.id === s || x.no.toLowerCase() === s);
    if (!t) throw new Error(`There is no ticket ${v}. Use list_tickets to find it.`);
    return t;
  }
  const roundsOf = async (db: Reader, t: Ticket) =>
    (await db.all('rounds')).filter((r) => r.t === t.id).sort((a, b) => (a.at < b.at ? -1 : 1));
  async function describer(db: Reader) {
    const [tags, rounds, team] = [await db.all('tags'), await db.all('rounds'), await people()];
    const [projects, sprints] = [await db.all('projects'), await db.all('sprints')];
    const name = (who: string) => team.find((p) => p.id === who)?.name ?? who;
    const tagNames = (t: Ticket) => (t.tags ?? []).map((id) => tags.find((x) => x.id === id)?.name).filter((n): n is string => !!n);
    const brief = (t: Ticket) => ({
      ticket: t.no,
      title: t.title,
      stage: t.stage,
      designer: t.who ? name(t.who) : 'nobody yet',
      picked_up: pickedAt(t) || 'not yet',
      asked_by: t.from,
      needed_by: t.due || undefined,
      tags: tagNames(t),
      project: projects.find((p) => p.id === t.project)?.name,
      sprint: sprints.find((s) => s.id === t.sprint)?.name,
      rounds: rounds.filter((r) => r.t === t.id).length,
      tomato: t.tom || undefined,
    });
    return { name, tagNames, brief };
  }

  const TOOLS: Tool[] = [
    {
      name: 'list_tickets',
      perm: 'read',
      description: 'List design tickets, newest first. Filter by stage, by tag or by words in the title.',
      inputSchema: input({ stage: { ...text, enum: stageIds }, tag: text, query: text }),
      async run(a) {
        const d = await describer(store);
        const tag = String(a.tag ?? '').toLowerCase();
        return (await store.all('tickets'))
          .filter(
            (t) =>
              (!a.stage || t.stage === a.stage) &&
              contains(a.query, t.title, t.no) &&
              (!tag || d.tagNames(t).some((n) => n.toLowerCase() === tag)),
          )
          .sort(byNewest)
          .slice(0, 100)
          .map(d.brief);
      },
    },
    {
      name: 'get_ticket',
      perm: 'read',
      description:
        'Read one ticket with its brief, every feedback round, what people said, what changed, and each decision with its reason.',
      inputSchema: input({ ticket: { ...text, description: 'Such as DSN-24' } }, ['ticket']),
      async run(a) {
        const t = await find(store, a.ticket);
        const [d, feedback, rounds] = [await describer(store), await store.all('feedback'), await roundsOf(store, t)];
        const comments = (await store.all('comments')).filter((c) => c.t === t.id);
        return {
          ...d.brief(t),
          brief: t.brief ?? '',
          before_hand_off: t.open ?? [],
          comments: comments.map((c) => ({ from: d.name(c.who), text: c.text, status: c.health, at: c.at })),
          rounds: rounds.map((r, i) => ({
            round: i + 1,
            title: r.title,
            shows: r.what ?? '',
            at: r.at,
            status: r.status || undefined,
            figma: r.figma || undefined,
            decision: r.dec || undefined,
            why: r.why || undefined,
            feedback: feedback
              .filter((f) => f.r === r.id)
              .map((f) => ({
                from: d.name(f.who),
                source: f.src,
                text: f.text,
                outcome: f.ok === true ? 'changed' : f.ok === false ? 'kept' : 'to decide',
                note: f.did || undefined,
              })),
          })),
        };
      },
    },
    {
      name: 'list_decisions',
      perm: 'read',
      description: 'List design decisions and why each was made, newest first. Useful before proposing a direction.',
      inputSchema: input({ query: text }),
      async run(a) {
        const tickets = new Map((await store.all('tickets')).map((t) => [t.id, t]));
        return (await store.all('rounds'))
          .sort(byNewest)
          .flatMap((r) => {
            const t = tickets.get(r.t);
            return r.dec && t && contains(a.query, r.dec, r.why, t.title)
              ? [{ decision: r.dec, why: r.why ?? '', ticket: t.no, title: t.title, at: r.at }]
              : [];
          })
          .slice(0, 100);
      },
    },
    {
      name: 'list_projects',
      perm: 'read',
      description: 'List design projects with their sprints, latest status update and how many tickets are in each stage.',
      inputSchema: input({}),
      async run() {
        const [tickets, comments, sprints] = [await store.all('tickets'), await store.all('comments'), await store.all('sprints')];
        return (await store.all('projects')).map((p) => {
          const update = comments.filter((c) => c.t === p.id && c.health).sort(byNewest)[0];
          const own = tickets.filter((t) => t.project === p.id);
          return {
            project: p.name,
            about: p.about ?? '',
            needed_by: p.due || undefined,
            finished: !!p.done,
            sprints: sprints.filter((s) => s.project === p.id).map(({ name, goal, from, to }) => ({ sprint: name, goal, from, to })),
            tickets: Object.fromEntries(stageIds.map((s) => [s, own.filter((t) => t.stage === s).length])),
            status: update && { health: update.health, text: update.text, at: update.at },
          };
        });
      },
    },
    {
      name: 'create_ticket',
      perm: 'create',
      description: 'Create a design ticket. New tags are made when they do not exist yet.',
      inputSchema: input(
        {
          title: text,
          brief: text,
          tags: { type: 'array', items: text },
          designer: { ...text, description: 'A person’s name. Leave out if unsure.' },
          project: { ...text, description: 'The name of a project. Use list_projects to find it.' },
          sprint: { ...text, description: 'The name of a sprint in that project, or of one on its own.' },
          from: { ...text, enum: teamIds, description: 'The team that is asking.' },
          needed_by: { ...text, description: 'A date, such as 2027-01-15.' },
        },
        ['title'],
      ),
      async run(a, agent) {
        const title = need(a.title, 'A title', 300);
        const designer = String(a.designer ?? '').toLowerCase();
        const who = designer && (await people()).find((p) => !p.off && p.name.toLowerCase().startsWith(designer))?.id;
        const wanted = String(a.project ?? '').toLowerCase();
        const project = wanted && (await store.all('projects')).find((p) => p.name.toLowerCase() === wanted)?.id;
        const wantedSprint = String(a.sprint ?? '').toLowerCase();
        // Two projects can both have a sprint 1.
        const sprint =
          wantedSprint &&
          (await store.all('sprints')).find(
            (s) => s.name.toLowerCase() === wantedSprint && (!s.project || !wanted || s.project === project),
          );
        const made = await store.change(async (w) => {
          const tags: string[] = [];
          for (const raw of (Array.isArray(a.tags) ? a.tags : []).slice(0, 10)) {
            const name = need(raw, 'A tag', 60);
            const old = (await w.all('tags')).find((x) => x.name.toLowerCase() === name.toLowerCase());
            tags.push((old ?? (await w.save('tags', newId('t'), { name, c: 0 }))).id);
          }
          const id = newId('dsn-');
          return w.save('tickets', id, {
            no: await w.ticketNo('', id),
            title,
            brief: String(a.brief ?? ''),
            tags,
            who: who || '',
            project: (sprint && sprint.project) || project || '',
            sprint: sprint ? sprint.id : '',
            stage: 'brief',
            picked: null,
            from: teamIds.find((x) => x === a.from) ?? 'design',
            due: String(a.needed_by ?? ''),
            tom: '',
            open: [],
            at: now(),
            by: agent.name,
          });
        });
        return (await describer(store)).brief(made);
      },
    },
    {
      name: 'add_feedback',
      perm: 'feedback',
      description: 'Add feedback to the latest round of a ticket.',
      inputSchema: input({ ticket: text, text }, ['ticket', 'text']),
      run: (a, agent) =>
        store.change(async (w) => {
          const t = await find(w, a.ticket);
          const said = need(a.text, 'The feedback', 10000);
          const r =
            (await roundsOf(w, t)).pop() ??
            (await w.save('rounds', newId('r'), { t: t.id, title: 'Round 1', what: '', img: '', at: now(), by: agent.name }));
          await w.save('feedback', newId('f'), {
            t: t.id,
            r: r.id,
            who: agent.name,
            src: 'Agent',
            text: said,
            ok: null,
            did: '',
            at: now(),
          });
          return { added: true, ticket: t.no, round: (await roundsOf(w, t)).length };
        }),
    },
    {
      name: 'add_comment',
      perm: 'feedback',
      description: 'Comment on a ticket. Add a status to say how the work is going.',
      inputSchema: input({ ticket: text, text, status: { ...text, enum: HEALTH.map((h) => h.id) } }, ['ticket', 'text']),
      run: (a, agent) =>
        store.change(async (w) => {
          const t = await find(w, a.ticket);
          const health = HEALTH.find((h) => h.id === a.status)?.id;
          await w.save('comments', newId('c'), {
            t: t.id,
            who: agent.name,
            text: need(a.text, 'The comment', 10000),
            at: now(),
            ...(health && { health }),
          });
          return { added: true, ticket: t.no };
        }),
    },
    {
      name: 'move_ticket',
      perm: 'move',
      description: 'Move a ticket to another stage.',
      inputSchema: input({ ticket: text, stage: { ...text, enum: stageIds } }, ['ticket', 'stage']),
      async run(a, agent) {
        const stage = stageIds.find((s) => s === a.stage) as StageId | undefined;
        if (!stage) throw new Error(`Use one of: ${stageIds.join(', ')}`);
        const moved = await store.change(async (w) => {
          const t = await find(w, a.ticket);
          return w.save('tickets', t.id, { ...t, ...movedTo(t, stage, agent.name, now()) });
        });
        return (await describer(store)).brief(moved);
      },
    },
  ];

  return async (agent: Agent, m: Request) => {
    const ok = (result: unknown) => ({ jsonrpc: '2.0', id: m.id, result });
    const bad = (code: number, message: string) => ({ jsonrpc: '2.0', id: m?.id ?? null, error: { code, message } });
    if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return bad(-32600, 'Not a JSON-RPC request.');
    if (m.id === undefined) return null;
    const mine = TOOLS.filter((t) => agent.perms.includes(t.perm));
    switch (m.method) {
      case 'initialize':
        return ok({
          protocolVersion: VERSIONS.find((v) => v === m.params?.protocolVersion) ?? VERSIONS[0],
          capabilities: { tools: {} },
          serverInfo: { name: 'basil', version: '12.0.0' },
          instructions:
            'Basil holds a design team’s tickets, feedback rounds and decisions. Read past decisions before suggesting a direction.',
        });
      case 'ping':
        return ok({});
      case 'tools/list':
        return ok({
          tools: mine.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
            annotations: { readOnlyHint: t.perm === 'read', destructiveHint: false, openWorldHint: false },
          })),
        });
      case 'tools/call': {
        const tool = mine.find((t) => t.name === m.params?.name);
        if (!tool) return bad(-32602, 'That tool doesn’t exist, or this agent isn’t allowed to use it.');
        try {
          return ok({ content: [{ type: 'text', text: JSON.stringify(await tool.run(m.params?.arguments ?? {}, agent), null, 1) }] });
        } catch (e) {
          return ok({ isError: true, content: [{ type: 'text', text: (e as Error).message }] });
        }
      }
      default:
        return bad(-32601, 'Unknown method.');
    }
  };
}
