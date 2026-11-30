// Part three of the tutorial in the guide (steps 14 and 15): test and ship. Neither changes the project; each reads what a workshop has
// seen happen in this page (src/studio/seen.ts): a walk recorded in the Playtest and replayed, and an export written from the saved game.

import { result } from './read.js';
                                            

export const SHIP_STEPS                       = [
  {
    id: 'record-a-walk',
    number: 14,
    title: 'record a walk and replay it',
    text: 'Record a walk. In the Playtest open Tools, press Record, walk, then press Stop. The studio replays the recording at once. The guide goes on when the replay ends in the digest the recording stores.',
    workshop: 'playtest',
    control: 'Tools, Recording: Record, walk, Stop; Download recording keeps the file',
    check: c => {
      const walk = c.seen.recording;
      if (walk === null) return result(['No walk has been recorded in this page. In the Playtest open Tools, press Record, walk, then press Stop.']);
      if (walk.steps === 0) return result(['The recording has no steps. Press Record, walk a little, then press Stop.']);
      return result(walk.matched ? [] : ['The replay of the recording did not end in its digest. Record the walk again.']);
    },
  },
  {
    id: 'package-a-desktop-folder',
    number: 15,
    title: 'package a desktop folder',
    text: 'Package a desktop folder. Save the project, open Export, press Check, then press Write the desktop folder. The guide goes on when a desktop folder has been written from the saved project.',
    workshop: 'export',
    control: 'Save in the header, then Check and Write the desktop folder in Export',
    check: c => {
      if (!c.valid) return result(['The project has problems; open the validation list and fix them first.']);
      return result([
        ...(c.dirty ? ['The project has unsaved changes. Press Save, because an export is made from the saved files.'] : []),
        ...(c.seen.exported.includes('desktop') ? [] : ['No desktop folder has been written. Open Export, press Check, then press Write the desktop folder.']),
      ]);
    },
  },
];
