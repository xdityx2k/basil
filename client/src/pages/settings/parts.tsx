// What every page of the settings is made of: sections, and rows with a name on the left and its control on the right.
import type { ReactNode } from 'react';

export const Section = ({ title, about, end, children }: { title?: string; about?: ReactNode; end?: ReactNode; children: ReactNode }) => (
  <section className="opts">
    {(title || about || end) && (
      <header>
        <span className="grow">
          {title && <h2>{title}</h2>}
          {about && <p className="mut">{about}</p>}
        </span>
        {end}
      </header>
    )}
    {children}
  </section>
);

interface OptionProps {
  name: ReactNode;
  about?: ReactNode;
  /** A picture before the name. */
  start?: ReactNode;
  /** The control goes under the name, where it has the whole width. */
  tall?: boolean;
  children?: ReactNode;
}
export const Option = ({ name, about, start, tall, children }: OptionProps) => (
  <div className={tall ? 'opt tall' : 'opt'}>
    {start}
    <span className="grow">
      <b>{name}</b>
      {about && <span className="mut">{about}</span>}
    </span>
    {children}
  </div>
);
