import { html, useState, useEffect, useRef } from '../preact-htm.js';
import { S, be, patch, drop, put, cover, roundsOf, feedbackOf, roundWord, addRound, addFeedback, captureFigma, figmaRef, safeImg, safeLink, person, when } from '../store.js';
import { G, Av, Bar, Icon, Pic, Seg, Pop, Edit, AddLine, Sheet, toast } from '../ui.js';
import { go } from '../nav.js';

export function Reviews() {
  const all = S.tickets.filter((t) => roundsOf(t.id).length), wait = all.filter((t) => t.stage === 'feedback'), rest = all.filter((t) => t.stage !== 'feedback');
  const [pick, setPick] = useState(false);
  const Tile = (t) => { const rs = roundsOf(t.id), r = rs[rs.length - 1]; return html`<button class="shot" key=${t.id} onClick=${() => go(`${t.id}~${rs.length}`)}><${Pic} r=${cover(t)} phone=${t.phone} /><span class="cap"><b>${t.title}</b><span class="mut">Round ${rs.length}, ${roundWord(r, true).toLowerCase()}</span></span></button>`; };
  return html`<${Bar} title="Reviews"><button class="btn pri" onClick=${() => setPick(true)}>Start a review</button><//>
    <div class="body"><div class="page wide">${wait.length > 0 && html`<section><h2>Waiting for feedback</h2><div class="shots">${wait.map(Tile)}</div></section>`}
      ${rest.length > 0 && html`<section><h2>Everything else</h2><div class="shots small">${rest.map(Tile)}</div></section>`}
      ${!all.length && html`<p class="empty">Add a picture or a Figma frame to a ticket and its review opens here.</p>`}</div></div>
    ${pick && html`<${NextRound} onClose=${() => setPick(false)} />`}`;
}

// A new round, from a Figma frame, a picture, or nothing yet.
export function NextRound({ t: given, onClose }) {
  const [id, setId] = useState(given?.id || S.tickets.find((t) => t.stage !== 'done')?.id || ''), [url, setUrl] = useState(''), [busy, setBusy] = useState(''), [err, setErr] = useState(''), file = useRef();
  const t = S.tickets.find((x) => x.id === id), n = t ? roundsOf(t.id).length + 1 : 1, ok = !!figmaRef(url);
  const open = () => { onClose(); go(`${id}~${n}`); };
  const fromFigma = async () => {
    setErr(''); setBusy('Getting the frame');
    const draft = { t: id, figma: url.trim() };
    if (!be().figma) { addRound(id, { figma: draft.figma }); toast('Round started. Add a picture, because Figma isn’t connected here.'); return open(); }
    const r = addRound(id, { figma: draft.figma });
    try { const g = await captureFigma(r); toast(g.added ? `Captured with ${g.added} ${g.added === 1 ? 'comment' : 'comments'}` : 'Captured. There are no comments on it yet.'); open(); }
    catch (e) { drop('rounds', r.id); setErr(e.message); setBusy(''); }
  };
  const fromFile = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (!be().upload) return setErr('Pictures can’t be added here. Ask for edit access.');
    setBusy('Adding your picture');
    try { addRound(id, { img: await be().upload(f) }); open(); } catch (x) { setErr(x.friendly || 'That picture didn’t upload. Try a PNG or JPG under 20 MB.'); setBusy(''); }
  };
  return html`<${Sheet} label="New round" onClose=${onClose}><h2>${given ? `Round ${n} of ${t.title}` : 'Start a review'}</h2>
    ${!given && html`<label class="lab">Ticket<select value=${id} onChange=${(e) => setId(e.target.value)}>${S.tickets.map((x) => html`<option key=${x.id} value=${x.id}>${x.title}</option>`)}</select></label>`}
    <label class="lab">Figma frame<input data-first class="inp" type="url" placeholder="Paste a link to the frame" value=${url} onInput=${(e) => { setUrl(e.target.value); setErr(''); }} onKeyDown=${(e) => e.key === 'Enter' && ok && !busy && fromFigma()} /></label>
    <p class="mut">Basil saves how the frame looks now, and every comment on it.</p>${err && html`<p class="red" role="alert">${err}</p>`}
    <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="vh" tabindex="-1" aria-hidden="true" ref=${file} onChange=${fromFile} />
    <div class="row wrap"><button class="btn" disabled=${!t || !!busy} onClick=${() => file.current.click()}>Use a picture</button><button class="btn" disabled=${!t || !!busy} onClick=${() => { addRound(id); open(); }}>Start empty</button><span class="grow"></span><button class="btn pri" disabled=${!ok || !t || !!busy} onClick=${fromFigma}>${busy || 'Capture'}</button></div><//>`;
}

const STATE = [[true, 'Changed'], [false, 'Kept'], [null, 'To decide']];
export function Review({ t, at }) {
  const rs = roundsOf(t.id), i = Math.min(Math.max(0, at), rs.length - 1), r = rs[i], prev = rs[i - 1], last = i === rs.length - 1;
  const [cmp, setCmp] = useState(false), [draft, setDraft] = useState(null), [on, setOn] = useState(''), [busy, setBusy] = useState(false), [next, setNext] = useState(false), panel = useRef(), strip = useRef(), file = useRef();
  useEffect(() => { setDraft(null); setOn(''); strip.current?.children[i]?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [r?.id]);
  useEffect(() => { const k = (e) => { if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.metaKey || e.ctrlKey) return; if (e.key === 'ArrowLeft' && i > 0) go(`${t.id}~${i}`); if (e.key === 'ArrowRight' && !last) go(`${t.id}~${i + 2}`); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [i, last]);
  const fb = feedbackOf(r.id), top = fb.filter((f) => !f.re || !fb.some((x) => x.id === f.re)), num = (f) => top.indexOf(f) + 1;
  const src = safeImg(r.wide) || safeImg(r.img), save = (c) => patch('rounds', r.id, c);
  const choose = (id) => { setOn(id); panel.current?.querySelector(`[data-f="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  const place = (e) => { const b = e.currentTarget.getBoundingClientRect(); setOn(''); setDraft({ x: ((e.clientX - b.left) / b.width) * 100, y: ((e.clientY - b.top) / b.height) * 100 }); };
  const settle = (status) => {
    const old = { status: r.status || '', said: r.said || null }, stage = t.stage;
    save({ status, said: { who: S.me, at: new Date().toISOString() } }); patch('tickets', t.id, { stage: status === 'approved' ? 'done' : 'refine' });
    toast(status === 'approved' ? `Round ${i + 1} approved and handed off` : 'Changes asked for', 'Undo', () => { save(old); patch('tickets', t.id, { stage }); });
  };
  const sync = async (picture) => { setBusy(true); try { const g = await captureFigma(r, { picture }); toast(g.added ? `${g.added} new ${g.added === 1 ? 'comment' : 'comments'} from Figma` : picture ? 'Picture updated' : 'No new comments in Figma'); } catch (e) { toast(e.message); } setBusy(false); };
  const onFile = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f || !be().upload) return; setBusy(true); try { save({ img: await be().upload(f), w: null, h: null, wide: '', thumb: '' }); } catch { toast('That picture didn’t upload. Try again.'); } setBusy(false); };
  const frame = (x, cls) => { const s = safeImg(x.wide) || safeImg(x.img); return s ? html`<img class=${cls} src=${s} alt=${x.title} draggable="false" />` : html`<div class="none">No picture</div>`; };
  const narrow = t.phone && !r.wide;

  const Item = (f) => { const kids = fb.filter((x) => x.re === f.id); return html`<article key=${f.id} data-f=${f.id} class="fb ${on === f.id ? 'on' : ''}" onClick=${() => setOn(f.id)}>
      <header>${f.x != null ? html`<span class="pin still">${num(f)}</span>` : html`<${Av} who=${f.who} s=${24} />`}<b>${person(f.who).name}</b><span class="mut">${f.src === 'review' ? when(f.at) : `${f.src}, ${when(f.at)}`}</span><span class="grow"></span><button class="ib act" aria-label="Delete this feedback" onClick=${(e) => { e.stopPropagation(); drop('feedback', f.id); toast('Feedback deleted', 'Undo', () => put('feedback', f)); }}><${G} n="x" s=${14} /></button></header>
      <p>${f.text}</p>${kids.map((k) => html`<p class="re" key=${k.id}><b>${person(k.who).first}</b> ${k.text}</p>`)}
      <${Seg} label="What happened" value=${f.ok ?? null} options=${STATE} onChange=${(ok) => patch('feedback', f.id, { ok })} />
      ${(f.ok != null || f.did) && html`<${Edit} multi cls="did" label="What was done about it" placeholder=${f.ok === false ? 'Why did it stay?' : 'What changed because of it?'} value=${f.did} onSave=${(did) => patch('feedback', f.id, { did })} />`}</article>`; };

  return html`<${Bar} title=${t.title} sub=${`Round ${i + 1} of ${rs.length}`} back=${() => go(t.id)}>
      ${prev && html`<button class="chip ico ${cmp ? 'on' : ''}" aria-pressed=${cmp} onClick=${() => { setCmp(!cmp); setDraft(null); }}><${G} n="compare" s=${16} />Compare</button>`}
      <${Pop} cls="chip ico" align="end" label="Figma" button=${html`<${G} n="link" s=${16} />Figma`}>${(close) => html`<div class="fig"><label class="lab">Frame link<input class="inp" type="url" placeholder="Paste a link to the frame" value=${r.figma || ''} onChange=${(e) => save({ figma: e.target.value.trim() })} /></label>
        <ul>${figmaRef(r.figma) && be().figma && html`<li><button class="mi" disabled=${busy} onClick=${() => { close(); sync(false); }}><${G} n="chat" s=${16} />Get new comments</button></li><li><button class="mi" disabled=${busy} onClick=${() => { close(); sync(true); }}><${G} n="refresh" s=${16} />Update the picture too</button></li>`}
          ${safeLink(r.figma) && html`<li><a class="mi" href=${r.figma} target="_blank" rel="noopener"><${G} n="out" s=${16} />Open in Figma</a></li>`}<li><button class="mi" onClick=${() => { close(); file.current.click(); }}><${G} n="pic" s=${16} />Use another picture</button></li></ul></div>`}<//>
      ${last && r.status !== 'approved' && html`<button class="btn" onClick=${() => settle('changes')}>Ask for changes</button><button class="btn pri" onClick=${() => settle('approved')}>Approve</button>`}
      ${last && r.status === 'approved' && html`<span class="okd"><${G} n="check" s=${16} w=${2.4} />Approved</span>`}<//>
    <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="vh" tabindex="-1" aria-hidden="true" ref=${file} onChange=${onFile} />
    <div class="rev"><div class="canvas">
        <div class="table ${cmp && prev ? 'cmp' : ''}">${busy && html`<p class="busy" role="status">Asking Figma</p>`}
          ${cmp && prev ? html`<figure><figcaption>Round ${i}</figcaption>${frame(prev, t.phone && !prev.wide ? 'ph' : '')}</figure><figure><figcaption>Round ${i + 1}</figcaption>${frame(r, narrow ? 'ph' : '')}</figure>`
          : src ? html`<div class="art ${narrow || (r.h > r.w * 1.5) ? 'ph' : ''}"><div class="hit" onClick=${place}><img src=${src} alt=${r.title} draggable="false" /></div>
              ${top.filter((f) => f.x != null).map((f) => html`<button key=${f.id} class="pin ${on === f.id ? 'on' : ''} ${f.ok != null ? 'kept' : ''}" style=${{ left: f.x + '%', top: f.y + '%' }} aria-label=${`Feedback ${num(f)}: ${f.text}`} onClick=${() => choose(f.id)}>${num(f)}</button>`)}
              ${draft && html`<span class="pin on" style=${{ left: draft.x + '%', top: draft.y + '%' }}>${top.length + 1}</span><${PinForm} key=${draft.x + draft.y} at=${draft} onClose=${() => setDraft(null)} onAdd=${(text) => { const f = addFeedback(r, text, draft); setDraft(null); setTimeout(() => choose(f.id), 60); }} />`}</div>`
          : html`<div class="none big"><p>This round has no picture yet.</p><button class="btn" onClick=${() => file.current.click()}>Add a picture</button></div>`}</div>
        <div class="film"><div ref=${strip}>${rs.map((x, k) => html`<button key=${x.id} class=${k === i ? 'on' : ''} aria-label=${`Round ${k + 1}: ${x.title}`} aria-pressed=${k === i} onClick=${() => go(`${t.id}~${k + 1}`)}><${Pic} r=${x} phone=${t.phone && !x.wide} /><span>${k + 1}</span></button>`)}</div><button class="ib" aria-label="Next round" title="Next round" onClick=${() => setNext(true)}><${G} n="plus" s=${18} /></button></div></div>
      <aside class="panel" ref=${panel}><div class="pn">
          <${Edit} cls="p-title" label="Round title" value=${r.title} onSave=${(title) => save({ title })} /><${Edit} multi cls="mut" label="What this round shows" placeholder="What does this round show?" value=${r.what} onSave=${(what) => save({ what })} />
          <section class="dec"><h3>Decision</h3><${Edit} cls="dn" label="Decision" placeholder="What did you decide?" value=${r.dec} onSave=${(dec) => save({ dec })} /><${Edit} multi cls="mut" label="Why" placeholder="And why?" value=${r.why} onSave=${(why) => save({ why })} />${rs.some((x) => x.id === r.pick) && html`<button class="ghost" onClick=${() => go(`${t.id}~${rs.findIndex((x) => x.id === r.pick) + 1}`)}>Went with round ${rs.findIndex((x) => x.id === r.pick) + 1}</button>`}</section>
          <section class="fbs"><h3>Feedback ${top.length > 0 && html`<span class="mut">${top.length}</span>`}</h3>${top.map(Item)}${!top.length && html`<p class="mut">${src ? 'Click anywhere on the design to leave feedback there.' : 'Nothing yet.'}</p>`}</section></div>
        <div class="say"><${AddLine} button="Add" placeholder="Add feedback" onAdd=${(text) => addFeedback(r, text)} /></div></aside></div>
    ${next && html`<${NextRound} t=${t} onClose=${() => setNext(false)} />`}`;
}
function PinForm({ at, onAdd, onClose }) {
  const [v, set] = useState(''), ref = useRef();
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return html`<form class="pinf ${at.x > 50 ? 'l' : ''}" style=${{ left: at.x + '%', top: at.y + '%' }} onSubmit=${(e) => { e.preventDefault(); if (v.trim()) onAdd(v.trim()); }} onKeyDown=${(e) => e.key === 'Escape' && (e.stopPropagation(), onClose())}>
    <textarea ref=${ref} rows="2" aria-label="Feedback here" placeholder="What do you see here?" value=${v} onInput=${(e) => set(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (v.trim()) onAdd(v.trim()); } }}></textarea><div class="row"><button type="button" class="ghost" onClick=${onClose}>Cancel</button><span class="grow"></span><button class="btn sml pri" disabled=${!v.trim()}>Add</button></div></form>`;
}
