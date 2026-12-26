import { html, useState } from '../preact-htm.js';
import { S, put, patch, drop, newId, today, myName, addTask, cover, roundsOf, person } from '../store.js';
import { G, Av, Bar, Pic, Check, AddLine, Tags, toast } from '../ui.js';
import { go, compose } from '../nav.js';

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
export function Today() {
  const h = new Date().getHours(), day = today(), goals = S.goals.filter((g) => g.day === day);
  const wait = S.tickets.filter((t) => t.stage === 'feedback'), tasks = S.tasks.filter((t) => !t.done).sort((a, b) => (b.order || 0) - (a.order || 0));
  const n = wait.length, line = n ? `${WORDS[n] || n} ${n === 1 ? 'design needs' : 'designs need'} feedback.` : 'No design is waiting on you.';
  return html`<${Bar} title=${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}><button class="btn pri" onClick=${() => compose({})}>New ticket</button><//>
    <div class="body"><div class="page">
      <p class="hello">Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}${myName() === 'Someone' ? '' : ', ' + myName()}. <span>${line}</span></p>
      ${n > 0 && html`<div class="shots">${wait.map((t) => { const rs = roundsOf(t.id), r = cover(t); return html`<button class="shot" key=${t.id} onClick=${() => go(rs.length ? `${t.id}~${rs.length}` : t.id)}><${Pic} r=${r} phone=${t.phone} /><span class="cap"><b>${t.title}</b><span class="mut">Round ${rs.length || 1} by ${person(t.who).first}</span></span></button>`; })}</div>`}
      <div class="two">
        <section><h2>Team goals</h2><ul class="list">${goals.map((g) => html`<li key=${g.id}><${Check} on=${g.done} label=${g.text} onClick=${() => patch('goals', g.id, { done: !g.done })} /><span class="grow ${g.done ? 'done-t' : ''}">${g.text}</span><button class="ib act" aria-label=${'Remove ' + g.text} onClick=${() => { drop('goals', g.id); toast('Goal removed', 'Undo', () => put('goals', g)); }}><${G} n="x" s=${15} /></button><${Av} who=${g.who} /></li>`)}</ul>
          <${AddLine} placeholder="What will you finish today?" onAdd=${(text) => put('goals', { id: newId('g'), who: S.me, text, done: false, day })} /></section>
        <section><h2>My tasks</h2><ul class="list">${tasks.slice(0, 5).map((t) => html`<li key=${t.id}><${Check} on=${t.done} label=${t.text} onClick=${() => { patch('tasks', t.id, { done: true }); toast('Done', 'Undo', () => patch('tasks', t.id, { done: false })); }} /><span class="grow">${t.text}</span></li>`)}</ul>
          <${AddLine} placeholder="Add a task" onAdd=${(v) => addTask(v)} />${tasks.length > 5 && html`<button class="ghost" onClick=${() => go('tasks')}>See all ${tasks.length}</button>`}</section>
      </div></div></div>`;
}

function Task({ t }) {
  return html`<li><${Check} on=${t.done} label=${t.text} onClick=${() => patch('tasks', t.id, { done: !t.done })} /><span class="tx ${t.done ? 'done-t' : ''}">${t.text}</span><${Tags} ids=${t.tags} /><span class="grow"></span>
    ${!t.done && html`<button class="btn sml act" onClick=${() => compose({ title: t.text, tags: t.tags || [], task: t })}>Make ticket</button>`}
    <button class="ib act" aria-label=${'Delete ' + t.text} onClick=${() => { drop('tasks', t.id); toast('Task deleted', 'Undo', () => put('tasks', t)); }}><${G} n="x" s=${15} /></button></li>`;
}
export function Tasks() {
  const [show, setShow] = useState(true), all = [...S.tasks].sort((a, b) => (b.order || 0) - (a.order || 0)), open = all.filter((t) => !t.done), done = all.filter((t) => t.done);
  return html`<${Bar} title="My tasks" sub=${html`<${G} n="lock" s=${14} /> Only you`} />
    <div class="body"><div class="page slim"><${AddLine} placeholder="Add a task, use # for tags" onAdd=${(v) => addTask(v)} />
      <ul class="list roomy">${open.map((t) => html`<${Task} key=${t.id} t=${t} />`)}</ul>${!open.length && html`<p class="empty">All clear.</p>`}
      ${done.length > 0 && html`<section><button class="fold" aria-expanded=${show} onClick=${() => setShow(!show)}>Done <span class="mut">${done.length}</span></button>${show && html`<ul class="list roomy">${done.map((t) => html`<${Task} key=${t.id} t=${t} />`)}</ul>`}</section>`}</div></div>`;
}
