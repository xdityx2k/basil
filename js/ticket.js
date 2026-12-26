import { html, useState, useEffect, useRef } from './preact-htm.js';
import { S, STAGES, stageOf, patch, drop, put, when, safeImg, safeLink, caps } from './store.js';
import { G, Icon, Av, Ring, Seg, Pic, Edit, AddLine, Check, Switch, TagPicker, names, toast } from './ui.js';
import { go } from './app.js';

const word = (t, i) => t.rounds[i].word && i < t.rounds.length - 1 ? t.rounds[i].word : i < t.rounds.length - 1 ? 'Adjusted' : t.rounds[i].fb.some((f) => f.ok == null) ? 'To decide' : t.rounds[i].fb.length ? 'Reviewed' : 'Needs feedback';
const STATE = [[true, 'Changed'], [false, 'Not changed'], [null, 'To decide']];

export function Ticket({ t, at: first }) {
  const n = t.rounds.length, [at, setAt] = useState(first ?? n - 1), [cmp, setCmp] = useState(false), [busy, setBusy] = useState(''); const file = useRef(), mode = useRef('next'), strip = useRef();
  const was = useRef(n);
  useEffect(() => { if (n > was.current) setAt(n - 1); was.current = n; }, [n]);
  useEffect(() => { const s = strip.current; if (s) s.scrollLeft = first != null ? first * 122 - 200 : s.scrollWidth; }, [n]);
  const i = Math.min(at, n - 1), r = t.rounds[i], prev = t.rounds[i - 1];
  const save = (c) => patch('tickets', t.id, c);
  const round = (c) => save((cur) => ({ rounds: cur.rounds.map((x, k) => (k === i ? { ...x, ...(typeof c === 'function' ? c(x) : c) } : x)) }));
  const item = (k, c) => round((x) => ({ fb: x.fb.map((f, j) => (j === k ? { ...f, ...c } : f)) }));
  const next = (img) => { save((cur) => ({ rounds: [...cur.rounds, { img: img || '', title: 'Round ' + (cur.rounds.length + 1), what: '', at: new Date().toISOString(), fb: [] }], stage: 'feedback' })); toast(`Round ${n + 1} started`); };
  const pickFile = (m) => { mode.current = m; if (!caps.assets && S.live) { if (m === 'next') next(); else toast('Only editors can add pictures here.'); return; } file.current.click(); };
  const onFile = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; let src;
    if (caps.assets) { setBusy('Adding your design'); try { src = '/_blob/' + (await caps.assets.upload(f)).id; } catch (x) { toast(x?.message || 'That picture didn’t upload. Try again.'); } setBusy(''); if (!src) return; } else src = URL.createObjectURL(f);
    if (mode.current === 'next') next(src); else round({ img: src });
  };
  const remove = () => { drop('tickets', t.id); go('tickets'); toast(`${t.no} deleted`, 'Undo', () => put('tickets', t)); };
  const src = r && (safeImg(r.wide) || safeImg(r.img)), pick = r?.pick != null && t.rounds[r.pick];

  return html`<div class="page">
    <${Edit} cls="title" label="Title" value=${t.title} onSave=${(title) => save({ title })} />
    <div class="props">
      <span>Stage</span><div><select class="pill pick c${stageOf(t.stage).c}" aria-label="Stage" value=${t.stage} onChange=${(e) => save({ stage: e.target.value })}>${STAGES.map((s) => html`<option key=${s.id} value=${s.id}>${s.name}</option>`)}</select></div>
      <span>Designer</span><div><${Av} name=${t.who} s=${24} /><select class="chev name-pick" aria-label="Designer" value=${t.who} onChange=${(e) => save({ who: e.target.value })}>${[...new Set([...names(), t.who])].map((x) => html`<option key=${x} value=${x}>${x}</option>`)}</select></div>
      <span>Tags</span><div><${TagPicker} ids=${t.tags || []} onChange=${(tags) => save({ tags })} /></div>
      <span>Tomato</span><div><${Switch} on=${t.tom} label="Show in Tomato" onClick=${() => save({ tom: t.tom ? '' : 'TOM' })} />${t.tom ? html`<span class="tom"><${Icon} n="tomato" s=${20} />${t.tom === 'TOM' ? 'Will be added' : t.tom} as ${t.tomState || stageOf(t.stage).tomato}</span>` : html`<span class="mut sm">Design only</span>`}</div>
    </div>
    <div class="brief"><${Edit} multi label="Brief" placeholder="What is this for, and what would make it great?" value=${t.brief} onSave=${(brief) => save({ brief })} /></div>

    <section style="margin-top:36px"><div class="sec"><h2>Feedback rounds</h2>${n > 1 && i > 0 && html`<${Seg} label="View" value=${cmp} options=${[[false, 'This round'], [true, 'Compare']]} onChange=${setCmp} />`}</div>
      <input type="file" accept="image/*" class="vh" tabindex="-1" aria-hidden="true" ref=${file} onChange=${onFile} />
      <div class="rounds" ref=${strip}>${t.rounds.map((x, k) => html`<button key=${k} class="rnd ${k === i ? 'on' : ''}" aria-pressed=${k === i} onClick=${() => setAt(k)}><${Pic} t=${x.wide ? null : t} r=${x.wide ? { img: x.wide } : x} /><span><b>Round ${k + 1}</b><span class="w">${word(t, k)}</span></span></button>`)}
        <button class="rnd new" onClick=${() => pickFile('next')} disabled=${!!busy}><span class="pic"><${G} n="plus" s=${22} /></span><b>${busy || (n ? 'Next round' : 'First round')}</b></button></div>
      ${r ? html`<div class="view">
        <div class="stage">${cmp && prev && html`<figure>${safeImg(prev.img) ? html`<img src=${safeImg(prev.wide) || safeImg(prev.img)} alt=${'Round ' + i} />` : html`<div class="blank grow">No picture</div>`}<figcaption>Round ${i}</figcaption></figure>`}
          ${src ? html`<figure><img src=${src} alt=${r.title} />${cmp && prev && html`<figcaption>Round ${i + 1}</figcaption>`}</figure>` : html`<div class="drop"><span>This round has no picture yet.</span><button class="btn" style="background:#e4e4e9;color:#1d1d1f" onClick=${() => pickFile('this')}>${busy || 'Add a picture'}</button></div>`}</div>
        <div class="notes">
          <div><div class="mut sm">Round ${i + 1}, ${when(r.at)}</div><h2 style="margin:3px 0 6px"><${Edit} label="Round title" value=${r.title} onSave=${(title) => round({ title })} /></h2>
            <${Edit} multi label="What this round shows" cls="mut" placeholder="What does this round show?" value=${r.what} onSave=${(what) => round({ what })} />
            ${safeLink(r.figma) && html`<a class="row" style="gap:5px;margin-top:10px;width:max-content" href=${r.figma} target="_blank" rel="noopener">Open in Figma <${G} n="out" s=${14} /></a>`}</div>
          <div><h3>Feedback</h3>
            ${r.fb.map((f, k) => html`<div class="fb" key=${k}><${Av} name=${f.who} s=${28} /><div class="body"><div class="sm"><b>${f.who}</b> <span class="mut">${f.src === 'review' ? 'in review' : 'from ' + f.src}</span></div><p>${f.text}</p>
              <div class="row wrap" style="margin-top:5px"><${Seg} label="What happened" value=${f.ok ?? null} options=${STATE} onChange=${(ok) => item(k, { ok })} /></div>
              <${Edit} multi cls="mut" label="What was done about it" placeholder=${f.ok === false ? 'Why did it stay?' : 'What changed because of it?'} value=${f.did} onSave=${(did) => item(k, { did })} /></div></div>`)}
            ${!r.fb.length && html`<p class="mut" style="padding:8px 0 14px">Nothing yet. Write down what people say, in their words.</p>`}
            <div style="margin-top:14px"><${AddLine} icon=${false} button="Add" placeholder="Record feedback" onAdd=${(text) => round((x) => ({ fb: [...x.fb, { who: S.me, src: 'review', text, ok: null, did: '' }] }))} /></div></div>
          <div class="dec"><${Icon} n="decisions" s=${28} /><div style="display:grid;gap:3px"><b><${Edit} label="Decision" placeholder="What did you decide?" value=${r.dec} onSave=${(dec) => round({ dec })} /></b><${Edit} multi cls="mut" label="Why" placeholder="And why?" value=${r.why} onSave=${(why) => round({ why })} />
            ${pick && html`<button class="ghost" style="color:var(--link);width:max-content" onClick=${() => setAt(r.pick)}>See round ${r.pick + 1}</button>`}</div></div>
        </div></div>` : html`<p class="empty">No rounds yet. Add the first design when there’s something to show.</p>`}
    </section>

    <section><div class="sec"><h2>Before hand-off</h2></div><ul class="list">${(t.open || []).map((o, k) => html`<li key=${k}><${Check} on=${o.done} label=${o.text} onClick=${() => save((c) => ({ open: c.open.map((x, j) => (j === k ? { ...x, done: !x.done } : x)) }))} /><span class="grow ${o.done ? 'done-t' : ''}">${o.text}</span><button class="ib act" aria-label=${'Remove ' + o.text} onClick=${() => save((c) => ({ open: c.open.filter((_, j) => j !== k) }))}><${G} n="x" s=${15} /></button></li>`)}</ul>
      <${AddLine} placeholder="Add something to settle first" onAdd=${(text) => save((c) => ({ open: [...(c.open || []), { text }] }))} /></section>
    <section><button class="ghost" style="color:var(--red)" onClick=${remove}>Delete ticket</button></section></div>`;
}
