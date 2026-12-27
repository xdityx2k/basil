import { ALERTS, mute, useMuted } from '../../data/alerts.ts';
import { Switch } from '../../parts/basics.tsx';
import { Option, Section } from './parts.tsx';

export function Alerts() {
  const muted = useMuted();
  return (
    <Section
      title="While Basil is open"
      about="A short line at the bottom of the screen, with a way to open it. Your Inbox keeps everything either way."
    >
      {ALERTS.map((a) => (
        <Option key={a.id} name={a.name} about={a.about}>
          <Switch on={!muted.includes(a.id)} label={a.name} onClick={() => mute(a.id, !muted.includes(a.id))} />
        </Option>
      ))}
    </Section>
  );
}
