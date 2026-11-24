// Opening and saving a project file. The File System Access API where the browser has it
// (the file keeps its handle, so Save writes back to it); otherwise a file input to open and
// a download link to save. A cancelled dialog gives null; any other failure is thrown.

interface WritableLike {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}
export interface FileHandleLike {
  readonly name: string;
  getFile(): Promise<{ text(): Promise<string> }>;
  createWritable(): Promise<WritableLike>;
}
interface PickerWindow {
  showOpenFilePicker?(options: unknown): Promise<FileHandleLike[]>;
  showSaveFilePicker?(options: unknown): Promise<FileHandleLike>;
}

export interface OpenedFile {
  readonly text: string;
  readonly name: string;
  /** Kept so Save can write back; null when the file came through the fallback. */
  readonly handle: FileHandleLike | null;
}
export interface SavedFile {
  readonly name: string;
  readonly handle: FileHandleLike | null;
}

const PICKER_TYPES = [{ description: 'Frontier Studio project', accept: { 'application/json': ['.json'] } }];
const picker = (): PickerWindow => window as unknown as PickerWindow;
const cancelled = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

export function canUseFilePicker(): boolean {
  return typeof picker().showOpenFilePicker === 'function' && typeof picker().showSaveFilePicker === 'function';
}

export async function openProjectFile(): Promise<OpenedFile | null> {
  const w = picker();
  if (w.showOpenFilePicker) {
    try {
      const [handle] = await w.showOpenFilePicker({ types: PICKER_TYPES, multiple: false });
      if (!handle) return null;
      return { text: await (await handle.getFile()).text(), name: handle.name, handle };
    } catch (e) {
      if (cancelled(e)) return null;
      throw e;
    }
  }
  return new Promise<OpenedFile | null>((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('cancel', () => resolve(null));
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      file.text().then(text => resolve({ text, name: file.name, handle: null }), reject);
    });
    input.click();
  });
}

/** Write `text`. With a handle it overwrites that file; without one it asks where (or downloads). */
export async function saveProjectFile(text: string, name: string, handle: FileHandleLike | null): Promise<SavedFile | null> {
  const w = picker();
  if (handle || w.showSaveFilePicker) {
    try {
      const target = handle ?? (await w.showSaveFilePicker!({ suggestedName: name, types: PICKER_TYPES }));
      const writable = await target.createWritable();
      await writable.write(text);
      await writable.close();
      return { name: target.name, handle: target };
    } catch (e) {
      if (cancelled(e)) return null;
      throw e;
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return { name, handle: null };
}
