// A small GLSL ES 3.00 interpreter, so the shader TEXT of src/gl can be run in Node (no GPU, no browser).
//
// It compiles the subset the shader uses into closures and runs them with 32-bit float arithmetic (every float operation is
// rounded with Math.fround, as a GPU's are), 32-bit wrap-around integers and unsigned integers, `texelFetch` on textures held as
// typed arrays, and the built-ins named in BUILTINS. It is strict where GLSL ES is strict, so a mistake a driver would reject is
// an error here: no implicit conversion between int, uint and float; a call to an unknown function; a declaration that
// shadows nothing it should; a `texelFetch` outside its texture (a GPU returns zeros or garbage there; a test should never rely on that).
//
// What it cannot show: how a real GPU rounds sin, sqrt and division (they differ by a few units in the last place from Math's),
// whether a driver accepts the source (only a browser compiles it), or how fast it is. docs/TESTING.md says so.

import type { Texture } from '../../src/gl/data.ts';

export type { Texture };

type Scalar = 'float' | 'int' | 'uint' | 'bool';
type Vec = 'vec2' | 'vec3' | 'vec4' | 'ivec2';
type Type = Scalar | Vec | 'sampler2D' | 'void';
type Closure = (fr: any[]) => any;
interface Typed {
  readonly t: Type;
  readonly f: Closure;
}

const fr32 = Math.fround;
const SIZE: Record<string, number> = { vec2: 2, vec3: 3, vec4: 4, ivec2: 2 };
const isVec = (t: Type): t is Vec => t in SIZE;
const elementOf = (t: Type): Scalar => (t === 'ivec2' ? 'int' : 'float');
const VEC_OF: Record<string, Record<number, Vec>> = { float: { 2: 'vec2', 3: 'vec3', 4: 'vec4' }, int: { 2: 'ivec2' } };

// ---- tokens --------------------------------------------------------------------------------------------------------

interface Token {
  readonly s: string;
  readonly kind: 'id' | 'num' | 'op';
  readonly line: number;
}

const OPS = ['<<=', '>>=', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '^^', '++', '--', '+=', '-=', '*=', '/='];

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  let line = 1;
  while (i < src.length) {
    const c = src[i]!;
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; }
      i += 2;
      continue;
    }
    if (c === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
    const num = /^(0[xX][0-9a-fA-F]+[uU]?|(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?[uUfF]?)/.exec(src.slice(i));
    if (num && (/\d/.test(c) || (c === '.' && /\d/.test(src[i + 1] ?? '')))) { out.push({ s: num[0], kind: 'num', line }); i += num[0].length; continue; }
    const id = /^[A-Za-z_][A-Za-z_0-9]*/.exec(src.slice(i));
    if (id) { out.push({ s: id[0], kind: 'id', line }); i += id[0].length; continue; }
    const op = OPS.find(o => src.startsWith(o, i));
    if (op) { out.push({ s: op, kind: 'op', line }); i += op.length; continue; }
    out.push({ s: c, kind: 'op', line });
    i++;
  }
  return out;
}

// ---- the compiler --------------------------------------------------------------------------------------------------

interface Variable {
  readonly t: Type;
  readonly slot: number;
}
interface FunctionDef {
  readonly ret: Type;
  readonly params: readonly Type[];
  slots: number;
  body: Closure | null;
}

const RET = Symbol('return');
let returned: any;

const TYPE_NAMES = new Set(['void', 'float', 'int', 'uint', 'bool', 'vec2', 'vec3', 'vec4', 'ivec2', 'sampler2D']);
const SKIPPED = new Set(['highp', 'mediump', 'lowp']);
const RESERVED = new Set(['half', 'flat', 'smooth', 'sample', 'input', 'output', 'filter', 'common', 'partition', 'active', 'inline', 'noinline', 'packed', 'fixed', 'long', 'short', 'double', 'external', 'interface', 'namespace', 'using', 'union', 'enum', 'typedef', 'template', 'this', 'resource', 'goto', 'sizeof', 'cast', 'asm', 'class', 'public', 'static', 'extern', 'volatile', 'unsigned', 'hvec2', 'hvec3', 'hvec4', 'fvec2', 'fvec3', 'fvec4', 'dvec2', 'dvec3', 'dvec4', 'sampler3D', 'superp']);

export interface Program {
  /** Set a uniform: a number, an array for a vector (ivec2 holds whole numbers), or a Texture for a sampler. */
  readonly uniforms: Record<string, unknown>;
  /** Run `main` for the fragment whose gl_FragCoord is (x, y) (the pixel's centre, y counted from the bottom); returns the colour it wrote. */
  run(x: number, y: number): readonly number[];
  /** The names the source declared as uniforms with their types, for a driver to match. */
  readonly declared: ReadonlyMap<string, string>;
  /** Call one of the shader's own functions with values of the types it declares (a vector is an array); for tests of a single piece. */
  call(name: string, ...args: unknown[]): any;
}

export function compileGlsl(source: string): Program {
  const toks = tokenize(source);
  let p = 0;
  const globals: Record<string, any> = Object.create(null);
  const globalTypes = new Map<string, Type>();
  const declared = new Map<string, string>();
  const functions = new Map<string, FunctionDef>();
  let scopes: Map<string, Variable>[] = [];
  let slots = 0;
  let current: FunctionDef | null = null;

  const err = (msg: string): never => { throw new Error(`GLSL line ${toks[Math.min(p, toks.length - 1)]?.line ?? '?'}: ${msg}`); };
  const peek = (k = 0): string => toks[p + k]?.s ?? '<end>';
  const next = (): string => { const t = toks[p++]; if (!t) return err('the source ends too soon'); return t.s; };
  const accept = (s: string): boolean => { if (peek() === s) { p++; return true; } return false; };
  const expect = (s: string): void => { if (!accept(s)) err(`expected '${s}' but found '${peek()}'`); };
  const ident = (): string => {
    const t = toks[p++];
    if (!t || t.kind !== 'id') return err(`expected a name but found '${t?.s ?? '<end>'}'`);
    if (RESERVED.has(t.s)) err(`'${t.s}' is a reserved word in GLSL ES 3.00`);
    return t.s;
  };
  const skipPrecision = (): void => { while (SKIPPED.has(peek())) p++; };
  const isType = (s: string): boolean => TYPE_NAMES.has(s);

  // -- variables --
  const lookup = (name: string): { read: Closure; t: Type; write?: (fr: any[], v: any) => void } | null => {
    for (let i = scopes.length - 1; i >= 0; i--) {
      const v = scopes[i]!.get(name);
      if (v) { const slot = v.slot; return { t: v.t, read: fr => fr[slot], write: (fr, val) => { fr[slot] = val; } }; }
    }
    const gt = globalTypes.get(name);
    if (gt) return { t: gt, read: () => globals[name], write: (_fr, val) => { globals[name] = val; } };
    return null;
  };
  const declare = (name: string, t: Type): number => {
    const scope = scopes[scopes.length - 1]!;
    if (scope.has(name)) err(`'${name}' is declared twice in one scope`);
    const slot = slots++;
    scope.set(name, { t, slot });
    return slot;
  };

  // -- arithmetic on the scalar types --
  const wrap = (t: Scalar): ((v: number) => number) => (t === 'float' ? fr32 : t === 'int' ? (v: number) => v | 0 : (v: number) => v >>> 0);
  const scalarOp = (op: string, t: Scalar): ((a: any, b: any) => any) => {
    const w = wrap(t);
    switch (op) {
      case '+': return (a, b) => w(a + b);
      case '-': return (a, b) => w(a - b);
      case '*': return t === 'float' ? (a, b) => fr32(a * b) : (a, b) => w(Math.imul(a, b));
      case '/':
        if (t === 'float') return (a, b) => fr32(a / b);
        return (a, b) => { if (b === 0) throw new Error('GLSL: integer division by zero'); return w(Math.trunc(a / b)); };
      case '%': return (a, b) => { if (b === 0) throw new Error('GLSL: integer remainder by zero'); return w(a % b); };
      case '&': return (a, b) => w(a & b);
      case '|': return (a, b) => w(a | b);
      case '^': return (a, b) => w(a ^ b);
      case '<<': return (a, b) => w(a << (b & 31));
      case '>>': return t === 'uint' ? (a, b) => w(a >>> (b & 31)) : (a, b) => w(a >> (b & 31));
      default: return err(`no operator '${op}' for ${t}`);
    }
  };

  const binary = (op: string, l: Typed, r: Typed): Typed => {
    const lf = l.f;
    const rf = r.f;
    if (op === '&&') { if (l.t !== 'bool' || r.t !== 'bool') err("'&&' needs bools"); return { t: 'bool', f: fr => lf(fr) && rf(fr) }; }
    if (op === '||') { if (l.t !== 'bool' || r.t !== 'bool') err("'||' needs bools"); return { t: 'bool', f: fr => lf(fr) || rf(fr) }; }
    if (['<', '>', '<=', '>=', '==', '!='].includes(op)) {
      if (l.t !== r.t || isVec(l.t)) err(`cannot compare ${l.t} with ${r.t}`);
      if (op === '<') return { t: 'bool', f: fr => lf(fr) < rf(fr) };
      if (op === '>') return { t: 'bool', f: fr => lf(fr) > rf(fr) };
      if (op === '<=') return { t: 'bool', f: fr => lf(fr) <= rf(fr) };
      if (op === '>=') return { t: 'bool', f: fr => lf(fr) >= rf(fr) };
      if (op === '==') return { t: 'bool', f: fr => lf(fr) === rf(fr) };
      return { t: 'bool', f: fr => lf(fr) !== rf(fr) };
    }
    if (['&', '|', '^', '<<', '>>'].includes(op)) {
      const shift = op === '<<' || op === '>>';
      const ok = (t: Type): boolean => t === 'int' || t === 'uint';
      if (!ok(l.t) || !ok(r.t) || (!shift && l.t !== r.t)) err(`'${op}' needs two ints or two uints, not ${l.t} and ${r.t}`);
      const fn = scalarOp(op, l.t as Scalar);
      return { t: l.t, f: fr => fn(lf(fr), rf(fr)) };
    }
    // + - * / %
    if (isVec(l.t) || isVec(r.t)) {
      const vt = isVec(l.t) ? l.t : (r.t as Vec);
      const el = elementOf(vt);
      const fn = scalarOp(op, el);
      const n = SIZE[vt]!;
      if (isVec(l.t) && isVec(r.t)) {
        if (l.t !== r.t) err(`cannot combine ${l.t} with ${r.t}`);
        return { t: vt, f: fr => { const a = lf(fr); const b = rf(fr); const o = new Array(n); for (let i = 0; i < n; i++) o[i] = fn(a[i], b[i]); return o; } };
      }
      const other = isVec(l.t) ? r.t : l.t;
      if (other !== el) err(`cannot combine ${l.t} with ${r.t}`);
      if (isVec(l.t)) return { t: vt, f: fr => { const a = lf(fr); const b = rf(fr); const o = new Array(n); for (let i = 0; i < n; i++) o[i] = fn(a[i], b); return o; } };
      return { t: vt, f: fr => { const a = lf(fr); const b = rf(fr); const o = new Array(n); for (let i = 0; i < n; i++) o[i] = fn(a, b[i]); return o; } };
    }
    if (l.t !== r.t || l.t === 'bool' || l.t === 'sampler2D' || l.t === 'void') err(`'${op}' cannot combine ${l.t} with ${r.t}; GLSL ES has no implicit conversion`);
    const fn = scalarOp(op, l.t as Scalar);
    return { t: l.t, f: fr => fn(lf(fr), rf(fr)) };
  };

  // -- built-in functions --
  const UNARY_FLOAT: Record<string, (x: number) => number> = {
    floor: Math.floor, ceil: Math.ceil, sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, exp2: x => 2 ** x,
    fract: x => x - Math.floor(x), sign: Math.sign,
  };
  const mapFloat = (a: Typed, fn: (x: number) => number): Typed => {
    if (a.t === 'float') { const af = a.f; return { t: 'float', f: fr => fr32(fn(af(fr))) }; }
    if (isVec(a.t) && a.t !== 'ivec2') { const n = SIZE[a.t]!; const af = a.f; return { t: a.t, f: fr => { const v = af(fr); const o = new Array(n); for (let i = 0; i < n; i++) o[i] = fr32(fn(v[i])); return o; } }; }
    return err(`this function needs a float or a float vector, not ${a.t}`);
  };
  const componentwise = (a: Typed, b: Typed, fn: (x: number, y: number) => number, name: string): Typed => {
    const af = a.f;
    const bf = b.f;
    if (a.t === b.t && !isVec(a.t)) {
      const w = a.t === 'float' ? fr32 : a.t === 'int' ? (v: number) => v | 0 : (v: number) => v >>> 0;
      if (a.t === 'bool' || a.t === 'sampler2D' || a.t === 'void') err(`${name} needs numbers`);
      return { t: a.t, f: fr => w(fn(af(fr), bf(fr))) };
    }
    if (isVec(a.t) && a.t === b.t) { const n = SIZE[a.t]!; return { t: a.t, f: fr => { const x = af(fr); const y = bf(fr); const o = new Array(n); for (let i = 0; i < n; i++) o[i] = fr32(fn(x[i], y[i])); return o; } }; }
    if (isVec(a.t) && b.t === 'float') { const n = SIZE[a.t]!; return { t: a.t, f: fr => { const x = af(fr); const y = bf(fr); const o = new Array(n); for (let i = 0; i < n; i++) o[i] = fr32(fn(x[i], y)); return o; } }; }
    return err(`${name} cannot take ${a.t} and ${b.t}`);
  };

  const fetch = (s: any, at: number[]): number[] => {
    const tex = s as Texture;
    const [x, y] = at as [number, number];
    if (!tex || x < 0 || y < 0 || x >= tex.width || y >= tex.height) throw new Error(`GLSL: texelFetch at (${x}, ${y}) lies outside a ${tex?.width}x${tex?.height} texture`);
    const i = (y * tex.width + x) * tex.channels;
    const d = tex.data;
    const v = (k: number): number => fr32(tex.normalized ? d[i + k]! / 255 : d[i + k]!);
    return tex.channels === 1 ? [v(0), 0, 0, 1] : [v(0), v(1), v(2), v(3)];
  };

  const call = (name: string, args: Typed[]): Typed => {
    const a = args[0];
    const need = (n: number): void => { if (args.length !== n) err(`${name} takes ${n} argument${n === 1 ? '' : 's'}`); };
    if (name in UNARY_FLOAT) { need(1); return mapFloat(a!, UNARY_FLOAT[name]!); }
    switch (name) {
      case 'abs': {
        need(1);
        if (a!.t === 'int') { const af = a!.f; return { t: 'int', f: fr => Math.abs(af(fr)) | 0 }; }
        return mapFloat(a!, Math.abs);
      }
      case 'min': need(2); return componentwise(a!, args[1]!, Math.min, 'min');
      case 'max': need(2); return componentwise(a!, args[1]!, Math.max, 'max');
      case 'mod': need(2); return componentwise(a!, args[1]!, (x, y) => fr32(x - fr32(y * Math.floor(fr32(x / y)))), 'mod');
      case 'clamp': {
        need(3);
        const lo = componentwise(a!, args[1]!, Math.max, 'clamp');
        const lof = lo.f;
        const hi = args[2]!;
        return componentwise({ t: lo.t, f: lof }, hi, Math.min, 'clamp');
      }
      case 'length': {
        need(1);
        if (!isVec(a!.t) || a!.t === 'ivec2') err('length takes a float vector');
        const af = a!.f;
        return { t: 'float', f: fr => { const v = af(fr) as number[]; let s = 0; for (const c of v) s = fr32(s + fr32(c * c)); return fr32(Math.sqrt(s)); } };
      }
      case 'texelFetch': {
        need(3);
        if (a!.t !== 'sampler2D' || args[1]!.t !== 'ivec2' || args[2]!.t !== 'int') err('texelFetch(sampler2D, ivec2, int)');
        const sf = a!.f;
        const pf = args[1]!.f;
        return { t: 'vec4', f: fr => fetch(sf(fr), pf(fr)) };
      }
      default: break;
    }
    const def = functions.get(name);
    if (!def) return err(`'${name}' is not a function this interpreter knows`);
    if (def.params.length !== args.length) err(`${name} takes ${def.params.length} arguments`);
    def.params.forEach((pt, i) => { if (pt !== args[i]!.t) err(`argument ${i + 1} of ${name} is ${args[i]!.t}, not ${pt}`); });
    const fs = args.map(x => x.f);
    return {
      t: def.ret,
      f: fr => {
        const frame = new Array(def.slots);
        for (let i = 0; i < fs.length; i++) frame[i] = fs[i]!(fr);
        const body = def.body!;
        const r = body(frame);
        if (r === RET) { const v = returned; returned = undefined; return v; }
        return undefined;
      },
    };
  };

  const construct = (name: string, args: Typed[]): Typed => {
    if (args.length === 0) err(`${name}() needs an argument`);
    if (name === 'float' || name === 'int' || name === 'uint' || name === 'bool') {
      if (args.length !== 1 || isVec(args[0]!.t)) err(`${name}() takes one scalar`);
      const af = args[0]!.f;
      const from = args[0]!.t;
      if (name === 'float') return { t: 'float', f: fr => fr32(Number(af(fr))) };
      if (name === 'bool') return { t: 'bool', f: fr => (from === 'bool' ? af(fr) : af(fr) !== 0) };
      const sat = (v: number): number => (Number.isFinite(v) ? v : 0);
      if (name === 'int') return { t: 'int', f: fr => (from === 'float' ? Math.max(-2147483648, Math.min(2147483647, Math.trunc(sat(af(fr))))) | 0 : Number(af(fr)) | 0) };
      return { t: 'uint', f: fr => (from === 'float' ? Math.trunc(sat(af(fr))) >>> 0 : Number(af(fr)) >>> 0) };
    }
    const n = SIZE[name]!;
    const el = elementOf(name as Type);
    const counts = args.map(x => { if (isVec(x.t)) { if (elementOf(x.t) !== el) err(`${name}() cannot take ${x.t}`); return SIZE[x.t]!; } if (x.t !== el) err(`${name}() needs ${el} components, not ${x.t}`); return 1; });
    const total = counts.reduce((s, c) => s + c, 0);
    const fs = args.map(x => x.f);
    if (args.length === 1 && counts[0] === 1) return { t: name as Type, f: fr => new Array(n).fill(fs[0]!(fr)) };
    if (total !== n) err(`${name}() needs ${n} components, got ${total}`);
    return { t: name as Type, f: fr => { const o: number[] = []; for (let i = 0; i < fs.length; i++) { const v = fs[i]!(fr); if (Array.isArray(v)) o.push(...v); else o.push(v); } return o; } };
  };

  // -- expressions (precedence climbing) --
  const LEVELS: string[][] = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];

  const parseNumber = (s: string): Typed => {
    if (/^0[xX]/.test(s)) {
      const unsigned = /[uU]$/.test(s);
      const v = parseInt(s.replace(/[uU]$/, ''), 16);
      return unsigned ? { t: 'uint', f: () => v >>> 0 } : { t: 'int', f: () => v | 0 };
    }
    if (/[uU]$/.test(s)) { const v = parseInt(s, 10) >>> 0; return { t: 'uint', f: () => v }; }
    if (/[.eE]/.test(s) || /[fF]$/.test(s)) { const v = fr32(parseFloat(s)); return { t: 'float', f: () => v }; }
    const v = parseInt(s, 10) | 0;
    return { t: 'int', f: () => v };
  };

  const swizzle = (base: Typed, comps: string): Typed => {
    if (!isVec(base.t)) return err(`'.${comps}' is not a field of ${base.t}`);
    const idx = [...comps].map(c => { const i = 'xyzw'.indexOf(c) >= 0 ? 'xyzw'.indexOf(c) : 'rgba'.indexOf(c); if (i < 0 || i >= SIZE[base.t]!) err(`'.${comps}' is not a valid swizzle of ${base.t}`); return i; });
    const el = elementOf(base.t);
    const bf = base.f;
    if (idx.length === 1) { const k = idx[0]!; return { t: el, f: fr => bf(fr)[k] }; }
    const t = VEC_OF[el]?.[idx.length];
    if (!t) return err(`'.${comps}' is not a valid swizzle of ${base.t}`);
    return { t, f: fr => { const v = bf(fr); return idx.map(k => v[k]); } };
  };

  function parseUnary(): Typed {
    if (accept('-')) { const a = parseUnary(); const af = a.f; if (isVec(a.t)) { const n = SIZE[a.t]!; return { t: a.t, f: fr => { const v = af(fr); const o = new Array(n); for (let i = 0; i < n; i++) o[i] = -v[i]; return o; } }; } if (a.t === 'float') return { t: 'float', f: fr => -af(fr) }; if (a.t === 'int') return { t: 'int', f: fr => -af(fr) | 0 }; return err(`cannot negate ${a.t}`); }
    if (accept('+')) return parseUnary();
    if (accept('!')) { const a = parseUnary(); if (a.t !== 'bool') err("'!' needs a bool"); const af = a.f; return { t: 'bool', f: fr => !af(fr) }; }
    if (accept('~')) { const a = parseUnary(); const af = a.f; const w = wrap(a.t as Scalar); if (a.t !== 'int' && a.t !== 'uint') err("'~' needs an int or uint"); return { t: a.t, f: fr => w(~af(fr)) }; }
    return parsePostfix();
  }

  function parseArgs(): Typed[] {
    const args: Typed[] = [];
    expect('(');
    if (!accept(')')) {
      do args.push(parseExpr()); while (accept(','));
      expect(')');
    }
    return args;
  }

  function parsePrimary(): Typed {
    const t = toks[p];
    if (!t) return err('the source ends too soon');
    if (t.kind === 'num') { p++; return parseNumber(t.s); }
    if (t.s === '(') { p++; const e = parseExpr(); expect(')'); return e; }
    if (t.s === 'true' || t.s === 'false') { p++; const v = t.s === 'true'; return { t: 'bool', f: () => v }; }
    if (t.kind === 'id') {
      p++;
      if (peek() === '(') {
        const args = parseArgs();
        if (isType(t.s) && t.s !== 'void' && t.s !== 'sampler2D') return construct(t.s, args);
        return call(t.s, args);
      }
      if (t.s === 'gl_FragCoord') return { t: 'vec4', f: () => globals['gl_FragCoord'] };
      const v = lookup(t.s);
      if (!v) return err(`'${t.s}' is not declared`);
      return { t: v.t, f: v.read };
    }
    return err(`unexpected '${t.s}'`);
  }

  function parsePostfix(): Typed {
    let e = parsePrimary();
    while (peek() === '.') { p++; e = swizzle(e, ident()); }
    return e;
  }

  function parseBinary(level: number): Typed {
    if (level === LEVELS.length) return parseUnary();
    let l = parseBinary(level + 1);
    while (LEVELS[level]!.includes(peek())) {
      const op = next();
      const r = parseBinary(level + 1);
      l = binary(op, l, r);
    }
    return l;
  }

  function parseExpr(): Typed {
    const c = parseBinary(0);
    if (accept('?')) {
      const a = parseExpr();
      expect(':');
      const b = parseExpr();
      if (c.t !== 'bool') err("the condition of '?:' must be a bool");
      if (a.t !== b.t) err(`'?:' branches are ${a.t} and ${b.t}`);
      const cf = c.f; const af = a.f; const bf = b.f;
      return { t: a.t, f: fr => (cf(fr) ? af(fr) : bf(fr)) };
    }
    return c;
  }

  // -- statements --
  const pushScope = (): void => { scopes.push(new Map()); };
  const popScope = (): void => { scopes.pop(); };

  function parseBlock(): Closure {
    expect('{');
    pushScope();
    const list: Closure[] = [];
    while (!accept('}')) list.push(parseStatement());
    popScope();
    return runList(list);
  }

  const runList = (list: Closure[]): Closure => (fr) => {
    for (let i = 0; i < list.length; i++) { const r = list[i]!(fr); if (r === RET) return RET; }
    return undefined;
  };

  /** `name op= expr` or `name++`; the left side is a plain variable. */
  function parseAssignOrCall(): Closure {
    const name = ident();
    if (peek() === '(') { p--; const e = parseExpr(); const ef = e.f; return fr => { ef(fr); return undefined; }; }
    const v = lookup(name);
    if (!v) return err(`'${name}' is not declared`);
    const w = v.write!;
    const rd = v.read;
    if (accept('++') || (peek() === '--' && accept('--'))) {
      const dec = toks[p - 1]!.s === '--';
      if (v.t !== 'int' && v.t !== 'uint') err("'++' needs an int");
      const wr = wrap(v.t as Scalar);
      return fr => { w(fr, wr(rd(fr) + (dec ? -1 : 1))); return undefined; };
    }
    const op = next();
    if (!['=', '+=', '-=', '*=', '/='].includes(op)) return err(`expected an assignment but found '${op}'`);
    const rhs = parseExpr();
    if (op === '=') {
      if (rhs.t !== v.t) err(`cannot assign ${rhs.t} to ${name}, which is ${v.t}`);
      const rf = rhs.f;
      return fr => { w(fr, rf(fr)); return undefined; };
    }
    const combined = binary(op[0]!, { t: v.t, f: rd }, rhs);
    if (combined.t !== v.t) err(`'${op}' would give ${combined.t}, not ${v.t}`);
    const cf = combined.f;
    return fr => { w(fr, cf(fr)); return undefined; };
  }

  function parseDeclaration(isConst: boolean): Closure {
    skipPrecision();
    const typeName = next();
    if (!isType(typeName) || typeName === 'void') err(`'${typeName}' is not a type`);
    const t = typeName as Type;
    const parts: Closure[] = [];
    do {
      const name = ident();
      let init: Typed | null = null;
      if (accept('=')) {
        init = parseExpr();
        if (init.t !== t) err(`cannot initialize ${name} (${t}) with ${init.t}`);
      } else if (isConst) err(`constant '${name}' needs a value`);
      const slot = declare(name, t);
      const initFn = init?.f;
      parts.push(fr => { fr[slot] = initFn ? initFn(fr) : undefined; return undefined; });
    } while (accept(','));
    expect(';');
    return runList(parts);
  }

  function parseStatement(): Closure {
    if (peek() === '{') return parseBlock();
    if (accept(';')) return () => undefined;
    if (accept('if')) {
      expect('(');
      const c = parseExpr();
      expect(')');
      if (c.t !== 'bool') err('an if needs a bool');
      pushScope();
      const a = parseStatement();
      popScope();
      let b: Closure | null = null;
      if (accept('else')) { pushScope(); b = parseStatement(); popScope(); }
      const cf = c.f;
      const bb = b;
      return fr => (cf(fr) ? a(fr) : bb ? bb(fr) : undefined);
    }
    if (accept('for')) {
      expect('(');
      pushScope();
      const init = isType(peek()) || SKIPPED.has(peek()) ? parseDeclaration(false) : (() => { const s = parseAssignOrCall(); expect(';'); return s; })();
      const cond = parseExpr();
      if (cond.t !== 'bool') err('the condition of a for needs a bool');
      expect(';');
      const step = parseAssignOrCall();
      expect(')');
      const body = parseStatement();
      popScope();
      const cf = cond.f;
      return fr => {
        init(fr);
        let guard = 0;
        while (cf(fr)) {
          const r = body(fr);
          if (r === RET) return RET;
          step(fr);
          if (++guard > 100000) throw new Error('GLSL: a loop ran more than 100000 times');
        }
        return undefined;
      };
    }
    if (accept('return')) {
      const ret = current!.ret;
      if (accept(';')) { if (ret !== 'void') err('this function must return a value'); return () => { returned = undefined; return RET; }; }
      const e = parseExpr();
      expect(';');
      if (e.t !== ret) err(`this function returns ${ret}, not ${e.t}`);
      const ef = e.f;
      return fr => { returned = ef(fr); return RET; };
    }
    if (accept('const')) return parseDeclaration(true);
    if (SKIPPED.has(peek()) || (isType(peek()) && peek(1) !== '(')) return parseDeclaration(false);
    const s = parseAssignOrCall();
    expect(';');
    return s;
  }

  // -- top level --
  pushScope(); // the file scope: global constants live here so functions see them
  const fileScope = scopes[0]!;
  const constants: { slot: number; f: Closure }[] = [];
  let mainDef: FunctionDef | null = null;

  while (p < toks.length) {
    if (accept('precision')) { while (!accept(';')) p++; continue; }
    if (accept('uniform')) {
      skipPrecision();
      const t = next() as Type;
      if (!isType(t)) err(`'${t}' is not a type`);
      const name = ident();
      expect(';');
      globalTypes.set(name, t);
      declared.set(name, t);
      continue;
    }
    if (accept('out')) {
      skipPrecision();
      const t = next() as Type;
      const name = ident();
      expect(';');
      globalTypes.set(name, t);
      continue;
    }
    if (peek() === 'const') {
      p++;
      skipPrecision();
      const t = next() as Type;
      const name = ident();
      expect('=');
      scopes = [fileScope];
      slots = 0;
      const e = parseExpr();
      expect(';');
      if (e.t !== t) err(`cannot initialize ${name} (${t}) with ${e.t}`);
      globalTypes.set(name, t);
      globals[name] = e.f([]);
      continue;
    }
    // A function.
    skipPrecision();
    const ret = next() as Type;
    if (!isType(ret)) err(`'${ret}' is not a type`);
    const name = ident();
    expect('(');
    const params: { name: string; t: Type }[] = [];
    if (!accept(')')) {
      do { accept('in'); skipPrecision(); const pt = next() as Type; if (!isType(pt)) err(`'${pt}' is not a type`); params.push({ name: ident(), t: pt }); } while (accept(','));
      expect(')');
    }
    const def: FunctionDef = { ret, params: params.map(x => x.t), slots: 0, body: null };
    if (functions.has(name)) err(`the function '${name}' is defined twice`);
    functions.set(name, def);
    current = def;
    scopes = [fileScope];
    pushScope();
    slots = 0;
    for (const prm of params) declare(prm.name, prm.t);
    def.body = parseBlock();
    popScope();
    def.slots = slots;
    if (name === 'main') mainDef = def;
    current = null;
  }
  void constants;
  if (!mainDef) throw new Error('GLSL: the source has no main()');
  const main = mainDef;
  const uniforms = new Proxy(globals, { set: (o, k: string, v) => { if (!declared.has(k)) throw new Error(`GLSL: the shader declares no uniform '${k}'`); o[k] = v; return true; }, get: (o, k: string) => o[k] }) as Record<string, unknown>;

  return {
    uniforms,
    declared,
    call(name: string, ...args: unknown[]): any {
      const def = functions.get(name);
      if (!def) throw new Error(`GLSL: the shader has no function '${name}'`);
      if (def.params.length !== args.length) throw new Error(`GLSL: ${name} takes ${def.params.length} arguments`);
      const frame = new Array(def.slots);
      args.forEach((a, i) => { frame[i] = a; });
      const r = def.body!(frame);
      const v = r === RET ? returned : undefined;
      returned = undefined;
      return v;
    },
    run(x: number, y: number): readonly number[] {
      for (const [name, type] of declared) if (globals[name] === undefined) throw new Error(`GLSL: the uniform '${name}' (${type}) was never set`);
      globals['gl_FragCoord'] = [fr32(x), fr32(y), 0.5, 1];
      const frame = new Array(main.slots);
      main.body!(frame);
      const out = globals['outColor'];
      if (!out) throw new Error('GLSL: main() did not write outColor');
      return out as number[];
    },
  };
}
