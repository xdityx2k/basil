import { html, useState, useEffect } from '../preact-htm.js';
import { S, be, emit, STAGES, person, ensureTag } from '../store.js';
import { G, Av, Bar, Icon, Ring, Tag, TagEdit, AddLine, Pop, Switch, Sheet, toast } from '../ui.js';
import { go } from '../nav.js';

const TABS = [['people', 'People', 'people'], ['connections', 'Connections', 'plug'], ['tags', 'Tags', 'tag'], ['you', 'You', 'me']];
export function Settings({ id }) {
  const tab = TABS.find((t) => t[0] === id) || TABS[0], Page = { people: People, connections: Connections, tags: TagList, you: You }[tab[0]];
  return html`<div class="split ${id ? 'open' : ''}"><div class="side"><header class="bar"><div class="t"><h1>Settings</h1></div></header><div class="scr">${TABS.map(([k, n, i]) => html`<button key=${k} class="sn ${tab[0] === k ? 'on' : ''}" aria-current=${tab[0] === k} onClick=${() => go('settings/' + k)}><${G} n=${i} />${n}</button>`)}</div></div>
    <div class="pane"><header class="bar"><button class="ib only-s" aria-label="All settings" onClick=${() => go('settings')}><${G} n="back" /></button><div class="t"><h1>${tab[1]}</h1></div></header><div class="body"><div class="set"><${Page} /></div></div></div></div>`;
}
const say = (e) => toast(e.friendly || e.message);
const copy = async (text, what) => { try { await navigator.clipboard.writeText(text); toast(what + ' copied'); } catch { toast('Copying is blocked here. Select the text and copy it.'); } };

function People() {
  const srv = S.kind === 'server', [link, setLink] = useState(null), call = be().call;
  const act = (p) => async (c, text) => { try { await call('PATCH', '/api/people/' + p.id, c); toast(text); } catch (e) { say(e); } };
  const make = async (kind, p) => { try { const d = await call('POST', kind === 'reset' ? `/api/people/${p.id}/reset` : '/api/invites', {}); setLink({ kind, p, url: location.origin + '/#' + (kind === 'reset' ? 'reset/' : 'join/') + d.token }); } catch (e) { say(e); } };
  const role = (p) => (srv ? p.role === 'admin' : p.id === S.me ? S.admin : p.role === 'admin');
  return html`<p class="mut">A super admin invites people, sets roles and manages connections. Everyone else can do all the design work, including making tags.</p>
    <div class="group">${S.people.map((p) => html`<div key=${p.id} class=${p.off ? 'off' : ''}><${Av} who=${p.id} s=${36} /><div class="grow"><b>${person(p.id).name}${p.id === S.me ? ' (you)' : ''}</b>${p.email && html`<span class="mut">${p.email}</span>`}${!srv && !p.uid && html`<span class="mut">Example person</span>`}</div>
      ${srv && S.admin && p.id !== S.me ? html`<${Pop} cls="chip" align="end" label=${'Role of ' + p.name} button=${p.off ? 'No access' : role(p) ? 'Super admin' : 'User'}>${(close) => { const a = act(p), x = (c, t) => () => { close(); a(c, t); }; return html`<ul>
          ${!p.off && html`<li><button class="mi" onClick=${x({ role: role(p) ? 'user' : 'admin' }, `${p.name} is now a ${role(p) ? 'user' : 'super admin'}`)}>${role(p) ? 'Make a user' : 'Make a super admin'}</button></li><li><button class="mi" onClick=${() => { close(); make('reset', p); }}>New password link</button></li>`}
          <li><button class="mi ${p.off ? '' : 'red'}" onClick=${x({ off: !p.off }, p.off ? `${p.name} can sign in again` : `${p.name} can no longer sign in`)}>${p.off ? 'Give access back' : 'Remove access'}</button></li></ul>`; }}<//>` : html`<span class="mut">${srv || p.uid || p.id === S.me ? (role(p) ? 'Super admin' : 'User') : ''}</span>`}</div>`)}</div>
    ${srv ? S.admin && html`<button class="btn pri" onClick=${() => make('invite')}>Invite someone</button>` : S.kind === 'claude' ? html`<p class="mut">Use Share at the top of this page to add people, with edit access if they’ll add things. They appear here once they open it. On your own server they create their own accounts from an invite link.</p>` : html`<p class="mut">Accounts and invites work once Basil runs on its server.</p>`}
    ${link && html`<${Sheet} label="Link" onClose=${() => setLink(null)}><h2>${link.kind === 'reset' ? `New password for ${link.p.name}` : 'Invite someone'}</h2><p class="mut">Send this link to one person. It works once, for ${link.kind === 'reset' ? 'one day' : 'seven days'}.</p><input class="inp" readonly aria-label="Link" value=${link.url} onFocus=${(e) => e.target.select()} /><div class="row"><span class="grow"></span><button class="btn" onClick=${() => setLink(null)}>Done</button><button class="btn pri" onClick=${() => copy(link.url, 'Link')}>Copy link</button></div><//>`}`;
}

const PERMS = [['read', 'Read tickets and decisions'], ['create', 'Create tickets'], ['feedback', 'Add feedback'], ['move', 'Move stages']];
function Connections() {
  const srv = S.kind === 'server', call = be().call, sv = S.server || {}, [list, setList] = useState([]), [made, setMade] = useState(null);
  const load = () => srv && S.admin && call('GET', '/api/agents').then((d) => setList(d.agents)).catch(say);
  useEffect(() => { load(); }, []);
  const add = async (name) => { try { const d = await call('POST', '/api/agents', { name, perms: ['read'] }); setMade({ name, url: `${location.origin}/mcp/${d.token}` }); load(); } catch (e) { say(e); } };
  const flip = async (a, p) => { const perms = a.perms.includes(p) ? a.perms.filter((x) => x !== p) : [...a.perms, p]; setList(list.map((x) => (x.id === a.id ? { ...x, perms } : x))); try { await call('PATCH', '/api/agents/' + a.id, { perms }); } catch (e) { say(e); load(); } };
  const cut = async (a) => { try { await call('DELETE', '/api/agents/' + a.id); toast(`${a.name} disconnected`); load(); } catch (e) { say(e); } };
  const State = ({ on, yes, no }) => html`<span class="mut">${on ? yes : no}</span>`;
  const fig = srv ? sv.figma : !!be().figma;
  return html`<section><h2>Agents</h2><p class="mut">Connect Claude, ChatGPT or any agent that supports MCP. Each one gets its own link, and does only what you allow.</p>
      ${srv && S.admin ? html`${list.length > 0 && html`<div class="group">${list.map((a) => html`<div key=${a.id} class="ag"><${Icon} n="agents" s=${40} /><div class="grow"><b>${a.name}</b><span class="mut">${a.used ? 'Last used ' + new Date(a.used).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) : 'Not used yet'}</span></div><button class="btn sml" onClick=${() => cut(a)}>Disconnect</button><div class="perm">${PERMS.map(([p, n]) => html`<label key=${p}><input type="checkbox" checked=${a.perms.includes(p)} onChange=${() => flip(a, p)} />${n}</label>`)}</div></div>`)}</div>`}<${AddLine} button="Connect" placeholder="Name an agent, such as Claude" onAdd=${add} />`
        : html`<div class="group"><div><${Icon} n="agents" s=${40} /><div class="grow"><b>${srv ? 'Managed by a super admin' : 'Ready on your own server'}</b><span class="mut">${srv ? 'Ask one of them to connect an agent.' : 'The server has a working MCP address for every agent you add.'}</span></div></div></div>`}</section>
    <section><h2>Apps</h2><div class="group">
      <div><${Icon} n="figma" s=${40} /><div class="grow"><b>Figma</b><span class="mut">${fig ? (srv ? 'New comments arrive by themselves.' : 'Captures frames and comments through your Figma connector.') : srv ? 'Needs a Figma token on the server.' : 'Comments need your Figma connector.'}</span></div><${State} on=${fig} yes="On" no="Off" /></div>
      <div><${Icon} n="whatsapp" s=${40} /><div class="grow"><b>WhatsApp</b><span class="mut">${sv.whatsapp ? 'Messages forwarded to your Basil number land in the inbox.' : 'Paste messages from your group into the inbox.'}</span></div>${sv.whatsapp ? html`<${State} on=${true} yes="On" />` : html`<button class="btn sml" onClick=${() => go('inbox')}>Open inbox</button>`}</div>
      <div><${Icon} n="tomato" s=${40} /><div class="grow"><b>Tomato</b><span class="mut">${sv.tomato ? 'Tickets marked for Tomato are sent as they change.' : 'Tickets can be marked for Tomato. Sending waits for engineering’s address.'}</span></div><${State} on=${sv.tomato} yes="On" no="Off" /></div></div></section>
    <section><h2>What engineering sees</h2><div class="group thin">${STAGES.map((s) => html`<div key=${s.id}><${Ring} stage=${s.id} /><span class="grow">${s.name}</span><span class="mut">${s.tomato}</span></div>`)}</div></section>
    ${made && html`<${Sheet} label="Agent link" onClose=${() => setMade(null)}><h2>Connect ${made.name}</h2><p class="mut">In ${made.name}, add a custom connector and paste this address. It’s shown once, and works like a password.</p><input class="inp" readonly aria-label="Address" value=${made.url} onFocus=${(e) => e.target.select()} /><div class="row"><span class="grow"></span><button class="btn" onClick=${() => setMade(null)}>Done</button><button class="btn pri" onClick=${() => copy(made.url, 'Address')}>Copy address</button></div><//>`}`;
}
function TagList() {
  const [ed, setEd] = useState(''), used = (t) => S.tickets.filter((x) => (x.tags || []).includes(t.id)).length;
  return html`<p class="mut">Anyone on the team can make, rename, recolour or delete a tag.</p><ul class="list">${S.tags.map((t) => (ed === t.id ? html`<${TagEdit} key=${t.id} t=${t} done=${() => setEd('')} />` : html`<li key=${t.id}><span class="grow"><${Tag} t=${t} /></span><span class="mut">${used(t)} ${used(t) === 1 ? 'ticket' : 'tickets'}</span><button class="ib" aria-label=${'Edit ' + t.name} onClick=${() => setEd(t.id)}><${G} n="edit" s=${16} /></button></li>`))}</ul><${AddLine} placeholder="New tag" onAdd=${(n) => ensureTag(n)} />`;
}
function You() {
  const p = person(S.me), srv = S.kind === 'server', call = be().call, [pw, setPw] = useState({ old: '', next: '' }), dt = be().desktop;
  const rename = async (name) => { try { await call('PATCH', '/api/me', { name }); } catch (e) { say(e); } };
  const change = async (e) => { e.preventDefault(); try { await call('POST', '/api/me/password', pw); setPw({ old: '', next: '' }); toast('Password changed. Other devices were signed out.'); } catch (x) { say(x); } };
  return html`<div class="group"><div><${Av} who=${S.me} s=${44} /><div class="grow"><b>${p.name}</b><span class="mut">${S.admin ? 'Super admin' : 'User'}</span></div>${srv && html`<button class="btn sml" onClick=${async () => { await call('POST', '/api/logout', {}).catch(() => {}); location.hash = ''; location.reload(); }}>Sign out</button>`}</div></div>
    ${srv && html`<section><h2>Name</h2><${AddLine} button="Save" placeholder=${p.name} onAdd=${rename} /></section><section><h2>Password</h2><form class="stack" onSubmit=${change}><input class="inp" type="password" autocomplete="current-password" placeholder="Current password" aria-label="Current password" value=${pw.old} onInput=${(e) => setPw({ ...pw, old: e.target.value })} /><input class="inp" type="password" autocomplete="new-password" placeholder="New password, 10 characters or more" aria-label="New password" value=${pw.next} onInput=${(e) => setPw({ ...pw, next: e.target.value })} /><button class="btn" disabled=${!pw.old || pw.next.length < 10}>Change password</button></form></section>`}
    ${dt && html`<section><h2>On your computer</h2><div class="group"><div><${Icon} n="basil" s=${44} /><div class="grow"><b>Basil app</b><span class="mut">Its own window, outside the browser.</span></div><button class="btn sml" onClick=${() => dt.go()}>${dt.state === 'installed' ? 'Open' : 'Install'}</button></div></div></section>`}`;
}
