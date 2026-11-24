// The one mount every planned workshop shares: its blurb and the backlog key that builds it.

import type { Workshop } from './workshop.ts';

export function planned(id: string, title: string, blurb: string, backlog: string): Workshop {
  return {
    id,
    title,
    blurb,
    status: 'planned',
    backlog,
    mount(host) {
      const box = document.createElement('div');
      box.className = 'planned';
      const h = document.createElement('h2');
      h.textContent = title;
      const p = document.createElement('p');
      p.textContent = blurb;
      const note = document.createElement('p');
      note.className = 'dim';
      note.textContent = `Planned: ${backlog} in docs/BACKLOG.md. Nothing here edits the project yet.`;
      box.append(h, p, note);
      host.append(box);
      return () => box.remove();
    },
  };
}
