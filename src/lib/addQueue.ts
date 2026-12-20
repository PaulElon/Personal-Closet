// Hand-off for files picked on one screen and reviewed on the next (File objects can't go in the URL).

let queue: File[] = [];
let owner: string | 'shared' | undefined;

export function setAddQueue(files: File[], ownerId?: string | 'shared'): void {
  queue = files.filter((f) => f.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp|gif|avif)$/i.test(f.name));
  owner = ownerId;
}

export function takeAddQueue(): { files: File[]; ownerId?: string | 'shared' } {
  const out = { files: queue, ownerId: owner };
  queue = [];
  owner = undefined;
  return out;
}

export function peekAddQueueSize(): number {
  return queue.length;
}
