// The one reader of module imports, shared by the layer gate (boundaries.mjs) and the export walk (export.mjs).
// It is a small tokenizer, not a line pattern: an import or re-export may be split over any number of lines, and
// a keyword inside a comment, a string or a template is not an import. Dynamic `import('x')` with a literal
// specifier is found; one whose specifier is computed cannot be followed, so it is reported with `spec: null`.

/** Words and symbols that may stand between `import` or `export` and `from`. */
const CLAUSE = new Set(['*', '{', '}', ',', 'as', 'type', 'default']);
/** After one of these a `/` starts a regular expression rather than dividing. */
const BEFORE_REGEX = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^', 'return', 'typeof', 'case', 'in', 'of', 'do', 'else']);

const isIdent = ch => /[A-Za-z0-9_$]/.test(ch);

/** Tokens of `text` as `{ t, line, start, end }` (offsets into `text`): words and symbols as `t`, strings as `s`. Comments are dropped. */
export function tokenize(text) {
  const out = [];
  let i = 0;
  let line = 1;
  const n = text.length;
  const last = () => out[out.length - 1];
  const regexAllowed = () => {
    const p = last();
    if (!p) return true;
    if (p.s !== undefined) return false;
    return BEFORE_REGEX.has(p.t);
  };
  while (i < n) {
    const ch = text[i];
    const at = i;
    if (ch === '\n') { line++; i++; continue; }
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '/' && text[i + 1] === '/') { while (i < n && text[i] !== '\n') i++; continue; }
    if (ch === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end < 0 ? n : end + 2;
      for (let k = i; k < stop; k++) if (text[k] === '\n') line++;
      i = stop;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const start = line;
      let s = '';
      i++;
      while (i < n && text[i] !== ch) {
        if (text[i] === '\\') { s += text[i + 1] ?? ''; i += 2; continue; }
        if (text[i] === '\n') line++;
        s += text[i++];
      }
      i++;
      out.push({ s, line: start, start: at, end: i });
      continue;
    }
    if (ch === '`') {
      // A template: skip to its end, minding nested `${ ... }` that may hold more templates.
      const start = line;
      let depth = 0;
      i++;
      while (i < n) {
        if (text[i] === '\\') { i += 2; continue; }
        if (text[i] === '\n') line++;
        if (depth === 0 && text[i] === '`') break;
        if (text[i] === '$' && text[i + 1] === '{') { depth++; i += 2; continue; }
        if (depth > 0 && text[i] === '}') { depth--; i++; continue; }
        if (depth > 0 && text[i] === '`') {
          // a nested template inside a substitution
          i++;
          while (i < n && text[i] !== '`') { if (text[i] === '\\') i++; if (text[i] === '\n') line++; i++; }
        }
        i++;
      }
      i++;
      out.push({ t: '`', line: start, start: at, end: i });
      continue;
    }
    if (ch === '/' && regexAllowed()) {
      i++;
      let inClass = false;
      while (i < n && (text[i] !== '/' || inClass) && text[i] !== '\n') {
        if (text[i] === '\\') i++;
        else if (text[i] === '[') inClass = true;
        else if (text[i] === ']') inClass = false;
        i++;
      }
      i++;
      while (i < n && isIdent(text[i])) i++;
      out.push({ t: '/re/', line, start: at, end: i });
      continue;
    }
    if (isIdent(ch)) {
      const start = i;
      while (i < n && isIdent(text[i])) i++;
      out.push({ t: text.slice(start, i), line, start, end: i });
      continue;
    }
    i++;
    out.push({ t: ch, line, start: at, end: i });
  }
  return out;
}

/**
 * Every module specifier `text` imports or re-exports, in order, as `{ spec, line, kind }`.
 * `kind` is `import`, `export` or `dynamic`; `spec` is null for a dynamic import that names no literal.
 * Type-only imports are included: erasing them is the compiler's business, and the layer rules hold for them too.
 */
export function scanImports(text) {
  const tokens = tokenize(text);
  const found = [];
  const word = (k, w) => tokens[k]?.t === w;
  const str = k => tokens[k]?.s;
  for (let k = 0; k < tokens.length; k++) {
    const tok = tokens[k];
    if (tok.t !== 'import' && tok.t !== 'export') continue;
    if (word(k - 1, '.')) continue; // a property named import or export
    if (tok.t === 'import') {
      if (word(k + 1, '(')) {
        found.push({ spec: str(k + 2) !== undefined && word(k + 3, ')') ? str(k + 2) : null, line: tok.line, kind: 'dynamic' });
        continue;
      }
      if (word(k + 1, '.')) continue; // import.meta
      if (str(k + 1) !== undefined) { found.push({ spec: str(k + 1), line: tok.line, kind: 'import' }); continue; }
    }
    // import <clause> from '...'   or   export <clause> from '...'
    let j = k + 1;
    if (tok.t === 'export' && !(word(j, '*') || word(j, '{') || (word(j, 'type') && (word(j + 1, '{') || word(j + 1, '*'))))) continue;
    while (j < tokens.length && tokens[j].s === undefined && (CLAUSE.has(tokens[j].t) || /^[A-Za-z_$][\w$]*$/.test(tokens[j].t)) && tokens[j].t !== 'from') j++;
    if (word(j, 'from') && str(j + 1) !== undefined) found.push({ spec: str(j + 1), line: tok.line, kind: tok.t });
  }
  return found;
}
