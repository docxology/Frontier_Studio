// A script's `say` as a dialogue box: each page of text is wrapped to the frame and, when it is
// longer than the box holds, split over more pages, so an author never has to count lines.
// Pure; the playtest and the player both open their box through here.

                                                
import {                drawDialogue, openDialogue, stepDialogue } from './dialogue.js';

/** A box for the pages a script says, each prefixed with the speaker's name when there is one. */
export function openSpeech(pages                   , frameWidth        , speaker                = null)           {
  if (pages.length === 0) throw new RangeError('A script says at least one page of text.');
  const boxes = pages.map(p => openDialogue(speaker === null ? p : `${speaker}: ${p}`, frameWidth));
  return { ...boxes[0] , pages: boxes.flatMap(b => b.pages) };
}

/** What a page needs to let scripts speak: one box at a time, and the acknowledgement the script waits for. */
                          
                                                        
                                                                                  
                                                                                       
                                           
                                                             
                           
                                 
                         
                                                                                                                                         
                               
                                                                                                  
                         
 

export function createSpeaker()          {
  let box                  = null;
  let confirm = false;
  return {
    say(pages, frameWidth, speaker) {
      box = openSpeech(pages, frameWidth, speaker);
    },
    step(advance, dt) {
      if (!box) return;
      stepDialogue(box, { advance }, dt);
      if (box.closed) {
        box = null;
        confirm = true;
      }
    },
    draw(frame) {
      if (box) drawDialogue(frame, box);
    },
    get open() {
      return box !== null;
    },
    get text() {
      return box === null ? null : box.pages[box.page] .join(' ');
    },
    takeConfirm() {
      const was = confirm;
      confirm = false;
      return was;
    },
  };
}
