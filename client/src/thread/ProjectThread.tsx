// Updates on a project. Each can also say how things are going.
import { useMemo, useState } from 'react';
import { HEALTH, type Health } from '../../../shared/model.ts';
import { useLevel } from '../data/store.ts';
import { addComment, postsOf } from '../data/talk.ts';
import { useComments } from '../data/work.ts';
import { cx, HealthMark } from '../parts/basics.tsx';
import { Composer } from './Composer.tsx';
import { Message } from './Message.tsx';
import { FoldAll } from './TicketThread.tsx';

export function ProjectThread({ project }: { project: string }) {
  const comments = useComments(project);
  const posts = useMemo(() => postsOf([], comments), [comments]);
  const mayChange = useLevel('tickets') === 2;
  const [health, setHealth] = useState<Health>();
  const send = (text: string) => {
    addComment(project, text, health && { health });
    setHealth(undefined);
  };
  return (
    <section className="updates">
      <header>
        <h2>Updates</h2>
        <span className="grow" />
        <FoldAll ids={posts.map((p) => p.id)} />
      </header>
      {posts.map((p) => (
        <Message key={p.id} post={p} onAnswer={(text) => addComment(project, text, { re: p.id })} />
      ))}
      <Composer placeholder="Write an update" onSend={send}>
        {mayChange && (
          <span className="healths" role="group" aria-label="How it’s going">
            {HEALTH.map((h) => (
              <button
                type="button"
                key={h.id}
                className={cx(h.id === health && 'on')}
                aria-pressed={h.id === health}
                onClick={() => setHealth(h.id === health ? undefined : h.id)}
              >
                <HealthMark health={h.id} />
              </button>
            ))}
          </span>
        )}
      </Composer>
    </section>
  );
}
