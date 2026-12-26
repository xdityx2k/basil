// Messages forwarded to Basil's WhatsApp number, from Meta's Cloud API.
import crypto from 'node:crypto';
import type { Config } from './config.ts';
import type { Store } from './docs.ts';

type Caption = { caption?: string };
interface Incoming {
  id: string;
  from: string;
  timestamp?: string;
  text?: { body?: string };
  image?: Caption;
  video?: Caption;
  document?: Caption;
}
interface Payload {
  entry?: { changes?: { value?: { contacts?: { wa_id: string; profile?: { name?: string } }[]; messages?: Incoming[] } }[] }[];
}

export const receiveWhatsapp = (cfg: Config, store: Store, body: Payload) =>
  store.change(async (w) => {
    for (const { value } of (body.entry ?? []).flatMap((e) => e.changes ?? [])) {
      const names = new Map((value?.contacts ?? []).map((c) => [c.wa_id, c.profile?.name]));
      for (const m of value?.messages ?? []) {
        const text = m.text?.body || m.image?.caption || m.video?.caption || m.document?.caption;
        const allowed = !cfg.whatsappFrom.length || cfg.whatsappFrom.includes(String(m.from));
        if (!text || !allowed || !(await w.firstTime(`wa:${m.id}`))) continue;
        const at = Number(m.timestamp ?? 0) * 1000 || Date.now();
        const id = `wa-${crypto.createHash('sha1').update(String(m.id)).digest('hex').slice(0, 20)}`;
        await w.save('messages', id, {
          who: names.get(m.from) || 'WhatsApp',
          src: 'WhatsApp',
          time: new Date(at).toISOString(),
          text,
          suggest: text.split('\n')[0]!.slice(0, 70),
          tags: [],
          order: at,
        });
      }
    }
  });
