// The Settings app: what is yours, what the team shares, and what only super admins decide.
import type { ReactNode } from 'react';
import { useBasil } from '../data/store.ts';
import { go, press, useRoute } from '../nav.ts';
import { Corner, cx, IconButton } from '../parts/basics.tsx';
import { Divider } from '../parts/Divider.tsx';
import { Symbol, type SymbolName } from '../parts/icons.tsx';
import { AccessPage } from './settings/AccessPage.tsx';
import { Account } from './settings/Account.tsx';
import { Alerts } from './settings/Alerts.tsx';
import { Connections } from './settings/Connections.tsx';
import { General } from './settings/General.tsx';
import { HomeAndPet } from './settings/HomeAndPet.tsx';
import { Members } from './settings/Members.tsx';
import { Sprints, TagList } from './settings/Planning.tsx';

interface Tab {
  id: string;
  name: string;
  icon: SymbolName;
  Page: () => ReactNode;
}
interface Group {
  name?: string;
  tabs: Tab[];
}
const MEMBERS: Tab = { id: 'people', name: 'Members', icon: 'people', Page: Members };
const YOURS: Group = {
  tabs: [
    { id: 'general', name: 'General', icon: 'gear', Page: General },
    { id: 'home', name: 'Home and pet', icon: 'paw', Page: HomeAndPet },
    { id: 'alerts', name: 'Notifications', icon: 'bell', Page: Alerts },
    { id: 'account', name: 'Account', icon: 'person', Page: Account },
  ],
};
const TEAM: Tab[] = [
  { id: 'sprints', name: 'Sprints', icon: 'sprint', Page: Sprints },
  { id: 'tags', name: 'Tags', icon: 'tag', Page: TagList },
];
const ADMIN: Group = {
  name: 'Admin settings',
  tabs: [
    MEMBERS,
    { id: 'access', name: 'Access', icon: 'lock', Page: AccessPage },
    { id: 'connections', name: 'Agents and apps', icon: 'plug', Page: Connections },
  ],
};
/** Everyone can see who is on the team. Only super admins get a part of their own. */
const groupsFor = (admin: boolean): Group[] =>
  admin ? [YOURS, { name: 'Team', tabs: TEAM }, ADMIN] : [YOURS, { name: 'Team', tabs: [MEMBERS, ...TEAM] }];

export default function Settings() {
  const { rest } = useRoute();
  const groups = groupsFor(useBasil((s) => s.admin));
  const current = groups.flatMap((g) => g.tabs).find((t) => t.id === rest) ?? YOURS.tabs[0]!;
  return (
    <div className={cx('split prefs', rest && 'open')}>
      <nav className="side" aria-label="Settings">
        <Divider of="settings" label="the list" />
        <header className="bar">
          <h1>Settings</h1>
        </header>
        <div className="scr">
          {groups.map((g) => (
            <section key={g.name ?? ''}>
              {g.name && <h3>{g.name}</h3>}
              {g.tabs.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  className={cx('sn', t === current && 'on')}
                  aria-current={t === current ? 'page' : undefined}
                  {...press(() => go(`settings/${t.id}`))}
                >
                  <Symbol name={t.icon} size={18} />
                  {t.name}
                </button>
              ))}
            </section>
          ))}
        </div>
      </nav>
      <div className="pane">
        <header className="bar">
          <IconButton icon="back" label="All settings" className="only-s" onClick={() => go('settings')} />
          <span className="grow" />
          <Corner />
        </header>
        <div className="body">
          <div className="set" key={current.id}>
            <h1>{current.name}</h1>
            <current.Page />
          </div>
        </div>
      </div>
    </div>
  );
}
