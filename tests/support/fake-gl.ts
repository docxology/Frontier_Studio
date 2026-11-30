// A stand-in WebGL2 context for the Node tests of src/gl/webgl.ts: it keeps no picture (there is no GPU) but answers the calls the
// painter makes the way a driver does, counts the objects the painter makes, and can be told to lose its context or to refuse the
// shader. What it cannot say is what a real driver draws; that is the browser checklist in docs/GL.md.

export interface FakeGl {
  readonly gl: WebGL2RenderingContext;
  readonly made: { shaders: number; programs: number; textures: number; draws: number };
  /** The context is lost from now on (`isContextLost` is true) until `restore`. */
  lose(): void;
  restore(): void;
  /** The driver's answer to the next compiles: true is accepted. */
  accept: boolean;
}

export function fakeGl(canvas: { width: number; height: number } = { width: 0, height: 0 }): FakeGl {
  const made = { shaders: 0, programs: 0, textures: 0, draws: 0 };
  const state = { lost: false, accept: true };
  const own: Record<string, unknown> = {
    canvas,
    isContextLost: () => state.lost,
    createShader: () => (made.shaders++, {}),
    createProgram: () => (made.programs++, {}),
    createTexture: () => (made.textures++, {}),
    getShaderParameter: () => state.accept,
    getProgramParameter: () => state.accept,
    getShaderInfoLog: () => (state.accept ? '' : 'ERROR: 0:12: unsupported'),
    getProgramInfoLog: () => '',
    getUniformLocation: () => ({}),
    drawArrays: () => void made.draws++,
    getError: () => 0,
    NO_ERROR: 0,
  };
  let next = 1;
  const gl = new Proxy(own, {
    get: (target, key) => {
      if (typeof key !== 'string') return undefined;
      if (key in target) return target[key];
      if (/^[A-Z][A-Z0-9_]*$/.test(key)) return (target[key] = next++); // a constant: any distinct number
      return () => undefined; // any other call does nothing
    },
  }) as unknown as WebGL2RenderingContext;
  return {
    gl,
    made,
    lose: () => void (state.lost = true),
    restore: () => void (state.lost = false),
    get accept() { return state.accept; },
    set accept(v: boolean) { state.accept = v; },
  };
}
