// Opening and saving a project as a folder: project.json, the map files it lists, and the art
// it names. The File System Access API where the browser has it (the folder keeps its handle,
// so Save writes every changed file back); otherwise a directory input to open and separate
// downloads to save, and the message says so. What is decided (which files, which changed) is
// src/studio/projectFolder.ts; this file only reads and writes. A cancelled dialog gives null;
// any other failure is thrown.

import { decodeImage, encodeImage } from '../web/imageCodec.ts';
import type { AtlasImage } from '../world/art.ts';
import { artFilesToSave } from './art/files.ts';
import { type FileText, type FolderFile, PROJECT_FILE, PROVENANCE_PATH, type Snapshot, assembleArt, assembleProject, assembleStrings, neededArtPaths, neededPaths, neededStringPaths, planArtSave, planSave, snapshotOf, stripRoot } from './projectFolder.ts';
import type { ProjectStore } from './store.ts';

interface WritableLike {
  write(data: string | Uint8Array): Promise<void>;
  close(): Promise<void>;
}
interface FileHandleLike {
  getFile(): Promise<File>;
  createWritable(): Promise<WritableLike>;
}
interface DirectoryLike {
  readonly name: string;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandleLike>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirectoryLike>;
}
interface PickerWindow {
  showDirectoryPicker?(options: unknown): Promise<DirectoryLike>;
}
const picker = (): PickerWindow => window as unknown as PickerWindow;
const cancelled = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';
const notFound = (e: unknown) => e instanceof DOMException && e.name === 'NotFoundError';

/** True when a folder can be opened and written back in place. */
export const canWriteFolders = (): boolean => typeof picker().showDirectoryPicker === 'function';

// What the map workshop shows beside its canvas when art could not be loaded.
let artNote: string | null = null;
/** Why the open project's art is not drawn, or null when nothing is known to be wrong. */
export const getArtNote = (): string | null => artNote;

type Reader = (path: string) => Promise<Blob | null>;

const readFromDirectory = (root: DirectoryLike): Reader => async (path) => {
  const parts = path.split('/');
  try {
    let at = root;
    for (const part of parts.slice(0, -1)) at = await at.getDirectoryHandle(part);
    return await (await at.getFileHandle(parts[parts.length - 1]!)).getFile();
  } catch (e) {
    if (notFound(e)) return null;
    throw e;
  }
};

async function writeToDirectory(root: DirectoryLike, file: FolderFile): Promise<void> {
  const parts = file.path.split('/');
  let at = root;
  for (const part of parts.slice(0, -1)) at = await at.getDirectoryHandle(part, { create: true });
  const writable = await (await at.getFileHandle(parts[parts.length - 1]!, { create: true })).createWritable();
  await writable.write(file.bytes ?? file.text ?? '');
  await writable.close();
}

interface Picked {
  readonly name: string;
  readonly read: Reader;
  readonly directory: DirectoryLike | null;
}

/** Ask for a folder. With a directory input the files come with paths such as `my-game/project.json`. */
async function pickFolder(): Promise<Picked | null> {
  const w = picker();
  if (w.showDirectoryPicker) {
    try {
      const directory = await w.showDirectoryPicker({ mode: 'readwrite' });
      return { name: directory.name, read: readFromDirectory(directory), directory };
    } catch (e) {
      if (cancelled(e)) return null;
      throw e;
    }
  }
  return new Promise<Picked | null>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.webkitdirectory = true;
    input.addEventListener('cancel', () => resolve(null));
    input.addEventListener('change', () => {
      const files = Array.from(input.files ?? []);
      if (files.length === 0) return resolve(null);
      const byPath = new Map(files.map(f => [stripRoot(f.webkitRelativePath || f.name), f as Blob]));
      const name = (files[0]!.webkitRelativePath || files[0]!.name).split('/')[0]!;
      resolve({ name, read: async (path) => byPath.get(path) ?? null, directory: null });
    });
    input.click();
  });
}

/** The PNG bytes of an image, through the page's canvas. */
const encodePng = async (image: AtlasImage): Promise<Uint8Array> => new Uint8Array(await (await encodeImage(image)).arrayBuffer());

/** Hand a file over as a download of its own. */
function download(file: FolderFile): void {
  const part = file.bytes ?? file.text ?? '';
  const type = file.path.endsWith('.png') ? 'image/png' : 'application/json';
  const url = URL.createObjectURL(new Blob([part as BlobPart], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = file.path.split('/').pop()!;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export interface SaveResult {
  /** What was done, in a sentence the header shows. */
  readonly message: string;
  /** True when every change is on disk (or downloaded); false when the art was refused, so the store must stay unsaved. */
  readonly complete: boolean;
}

export interface FolderSession {
  /** Ask for a folder and open the project in it. `confirmLoss` is asked first when the open project has unsaved changes. Resolves false when nothing was opened. */
  openFolder(confirmLoss: () => boolean): Promise<boolean>;
  /** True when Save should go through here: the project has map files or changed art, which a single project.json cannot hold. */
  handlesSave(): boolean;
  /** Write what changed. Returns what was done, or null when the dialog was cancelled. */
  save(): Promise<SaveResult | null>;
  /** Call after a single file was opened: later Saves must not write into a folder opened earlier. */
  forget(): void;
}

export function createFolderSession(store: ProjectStore): FolderSession {
  let directory: DirectoryLike | null = null;
  let baseline: Snapshot = snapshotOf(store.value, store.maps, store.strings);
  const hasMaps = () => Object.keys(store.maps).length > 0;
  const artChanged = () => artFilesToSave(store).files.length > 0;

  const rebase = () => {
    baseline = snapshotOf(store.value, store.maps, store.strings);
  };

  return {
    async openFolder(confirmLoss) {
      if (store.dirty && !confirmLoss()) return false;
      const picked = await pickFolder();
      if (!picked) return false;
      const project = await picked.read(PROJECT_FILE);
      if (!project) throw new Error(`The folder '${picked.name}' has no ${PROJECT_FILE} at its top level. Choose the folder that contains it.`);
      const files: FileText[] = [{ path: PROJECT_FILE, text: await project.text() }];
      // The project names the rest; read the map files it lists and the art its tilesets name.
      const first = assembleProject(files);
      const need = neededPaths(first.stored);
      for (const path of need.maps) {
        const blob = await picked.read(path);
        if (blob) files.push({ path, text: await blob.text() });
      }
      const assembled = assembleProject(files);
      const stringFiles: FileText[] = [];
      for (const path of neededStringPaths(assembled.stored)) {
        const blob = await picked.read(path);
        if (blob) stringFiles.push({ path, text: await blob.text() });
      }
      const strings = assembleStrings(assembled.stored, stringFiles);
      const artFiles: FolderFile[] = [];
      for (const path of neededArtPaths(assembled.stored)) {
        const blob = await picked.read(path);
        if (!blob) continue;
        artFiles.push(path === PROVENANCE_PATH ? { path, text: await blob.text() } : { path, bytes: new Uint8Array(await blob.arrayBuffer()) });
      }
      const art = await assembleArt(assembled.stored, artFiles, bytes => decodeImage(new Blob([bytes as BlobPart])));
      // An image or record that is missing is said here and the project still opens, drawn with the procedural textures.
      artNote = art.notes.length > 0 ? `${art.notes.join('; ')}, so what lacks art is drawn with the procedural textures.` : null;
      store.replace(assembled.stored, assembled.maps, strings);
      // setArt hands the page the images too, and replaces the last project's, so its art is never drawn for this one.
      store.setArt(art.images, art.provenance);
      directory = picked.directory;
      rebase();
      return true;
    },
    handlesSave: () => hasMaps() || artChanged(),
    async save() {
      const plan = planSave(baseline, store.value, store.maps, store.strings);
      const art = await planArtSave(store, encodePng);
      const left = plan.left.length > 0 ? ` ${plan.left.join(', ')} ${plan.left.length === 1 ? 'is' : 'are'} no longer listed and ${plan.left.length === 1 ? 'was' : 'were'} left in the folder.` : '';
      // The project and maps are saved even when the art is refused: they are valid on their own, and losing an hour of map work over a missing author name would be worse than a note.
      const refused = art.refused === null ? '' : ` ${art.refused} The project and map files were saved; fix this and Save again to write the art.`;
      const writes: FolderFile[] = [...plan.writes, ...art.writes];
      const complete = art.refused === null;
      if (writes.length === 0) {
        rebase();
        return { message: `${art.refused === null ? 'Nothing to write: every file is as it was opened or last saved.' : art.refused}${left}`, complete };
      }
      const names = writes.map(f => f.path).join(', ');
      if (directory) {
        for (const file of writes) await writeToDirectory(directory, file);
        rebase();
        return { message: `Saved ${names} into the folder '${directory.name}'.${left}${refused}`, complete };
      }
      // No folder to write into: hand over each changed file by itself.
      for (const file of writes) download(file);
      rebase();
      const where = art.writes.length > 0 ? ` Put the map files in the project's maps folder and the images and ${PROVENANCE_PATH} in its art folder, beside project.json.` : ` Put the map files in the project's maps folder, beside project.json.`;
      return { message: `This browser cannot write into a folder, so each changed file was downloaded by itself: ${names}.${where}${left}${refused}`, complete };
    },
    forget() {
      directory = null;
      rebase();
    },
  };
}
