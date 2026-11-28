// Where each manuscript lives, shared by facts.mjs (the numbers and the check) and figures.mjs (the pictures).

import { join } from 'node:path';
import { ROOT } from '../lib.mjs';

/** The manuscripts, each a project-shaped directory the docxology/template renders as its own lane. */
export const MANUSCRIPTS = {
  architecture: { lane: 'Frontier_Studio_Architecture', title: 'Frontier Studio: Architecture' },
  handbook: { lane: 'Frontier_Studio_Handbook', title: 'The Frontier Handbook' },
};

export const names = () => Object.keys(MANUSCRIPTS);
export const projectDir = name => join(ROOT, 'docs', 'manuscript', MANUSCRIPTS[name].lane);
export const sourceDir = name => join(projectDir(name), 'docs', 'manuscript');
export const figuresDir = name => join(projectDir(name), 'output', 'figures');
export const pdfDir = name => join(projectDir(name), 'output', 'pdf');
export const recordFile = name => join(pdfDir(name), `${name}.json`);
export const pdfFile = name => join(pdfDir(name), `${name}.pdf`);
