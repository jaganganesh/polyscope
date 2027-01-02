export interface DropFileEntry {
  readonly isFile: true;
  readonly isDirectory: false;
  readonly name: string;
  file(successCallback: (file: File) => void, errorCallback?: (error: unknown) => void): void;
}

export interface DropDirectoryReader {
  readEntries(
    successCallback: (entries: DropEntry[]) => void,
    errorCallback?: (error: unknown) => void,
  ): void;
}

export interface DropDirectoryEntry {
  readonly isFile: false;
  readonly isDirectory: true;
  readonly name: string;
  createReader(): DropDirectoryReader;
}

export type DropEntry = DropFileEntry | DropDirectoryEntry;

export interface DropDataTransferItem {
  webkitGetAsEntry?: () => unknown;
}

export interface DropDataTransfer {
  readonly files: ArrayLike<File>;
  readonly items?: ArrayLike<DropDataTransferItem>;
}

const MAX_DIRECTORY_DEPTH = 12;
const MAX_READ_BATCHES = 500;
const IGNORED_NAMES = new Set(['.ds_store', 'thumbs.db', '__macosx']);

const isIgnoredEntry = (name: string): boolean => IGNORED_NAMES.has(name.trim().toLowerCase());

const isDropEntry = (value: unknown): value is DropEntry => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.name !== 'string') return false;

  if (candidate.isFile === true && candidate.isDirectory === false) {
    return typeof candidate.file === 'function';
  }
  if (candidate.isDirectory === true && candidate.isFile === false) {
    return typeof candidate.createReader === 'function';
  }
  return false;
};

const readFileFromEntry = (entry: DropFileEntry): Promise<File | null> =>
  new Promise((resolve) => {
    entry.file(
      (file) => resolve(file),
      () => resolve(null),
    );
  });

const readAllDirectoryEntries = async (reader: DropDirectoryReader): Promise<DropEntry[]> => {
  const allEntries: DropEntry[] = [];

  for (let batchCount = 0; batchCount < MAX_READ_BATCHES; batchCount += 1) {
    const batch = await new Promise<DropEntry[]>((resolve) => {
      reader.readEntries(
        (entries) => resolve(entries),
        () => resolve([]),
      );
    });

    if (batch.length === 0) {
      break;
    }
    allEntries.push(...batch);
  }

  return allEntries;
};

const collectEntryFiles = async (entry: DropEntry, depth: number, out: File[]): Promise<void> => {
  if (depth > MAX_DIRECTORY_DEPTH || isIgnoredEntry(entry.name)) {
    return;
  }

  if (entry.isFile) {
    const file = await readFileFromEntry(entry);
    if (file && !isIgnoredEntry(file.name)) {
      out.push(file);
    }
    return;
  }

  if (entry.isDirectory) {
    const children = await readAllDirectoryEntries(entry.createReader());
    for (const child of children) {
      await collectEntryFiles(child, depth + 1, out);
    }
  }
};

export const extractFilesFromDataTransfer = async (
  dataTransfer: DropDataTransfer,
): Promise<File[]> => {
  const entries: DropEntry[] = [];

  if (dataTransfer.items) {
    for (let i = 0; i < dataTransfer.items.length; i += 1) {
      const item = dataTransfer.items[i];
      const rawEntry = item?.webkitGetAsEntry?.();
      if (isDropEntry(rawEntry)) {
        entries.push(rawEntry);
      }
    }
  }

  if (entries.length > 0) {
    const collected: File[] = [];
    for (const entry of entries) {
      await collectEntryFiles(entry, 0, collected);
    }
    return collected;
  }

  return Array.from(dataTransfer.files).filter((file) => !isIgnoredEntry(file.name));
};
