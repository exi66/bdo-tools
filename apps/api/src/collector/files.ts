// Saved replays: <dir>/<region>/<match>.repz, every one for a while (`purge`), <dir>/favorites/... for those users
// keep (a volume of its own, to be backed up), and <dir>/hold/... for those the parser could not be trusted with,
// which may take only so much space.
import { copyFile, mkdir, readdir, rename, stat, unlink, utimes, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';

/** Longer than any copy takes. */
const PART_MS = 60 * 60_000;

export class ReplayFiles {
  readonly dir: string;
  private readonly holdLimit: number;

  constructor(dir: string, holdLimit: number) {
    this.dir = dir;
    this.holdLimit = holdLimit;
  }

  private path(region: string, recordNo: string, held = false): string {
    return join(this.dir, held ? 'hold' : '', region, `${Number(recordNo)}.repz`);
  }

  isHeld(path: string): boolean {
    return path.startsWith(join(this.dir, 'hold') + sep);
  }

  /** Where the favourites are; every path of one begins with it. */
  get favorites(): string {
    return join(this.dir, 'favorites') + sep;
  }

  /**
   * Copies a file to the favourites or back and says where to, or null if there is none. The old one is left: remove
   * it once nothing speaks of it. Copied, because the two folders may be different volumes.
   */
  async copyAcross(path: string): Promise<string | null> {
    const favorite = path.startsWith(this.favorites);
    const to = favorite
      ? join(this.dir, relative(this.favorites, path))
      : join(this.favorites, relative(this.dir, path));
    const info = await stat(path).catch(() => null);
    if (!info) return null;
    await mkdir(dirname(to), { recursive: true });
    // Under another name until it is whole.
    try {
      await copyFile(path, `${to}.part`);
      await utimes(`${to}.part`, info.atime, info.mtime);
      await rename(`${to}.part`, to);
    } catch (error) {
      await this.remove(`${to}.part`);
      throw error;
    }
    return to;
  }

  /** The file's time is the match's: a reparse has nothing else to date it by. */
  private async write(path: string, data: Buffer, uploadedAt: Date | null): Promise<string> {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
    if (uploadedAt) await utimes(path, uploadedAt, uploadedAt);
    return path;
  }

  async save(region: string, recordNo: string, data: Buffer, uploadedAt: Date | null = null): Promise<string> {
    return this.write(this.path(region, recordNo), data, uploadedAt);
  }

  private async heldBytes(): Promise<number> {
    const root = join(this.dir, 'hold');
    const names = await readdir(root, { recursive: true }).catch(() => []);
    const sizes = await Promise.all(names.map((n) => stat(join(root, n)).then((s) => (s.isFile() ? s.size : 0))));
    return sizes.reduce((sum, size) => sum + size, 0);
  }

  /** Null when the held files have no room left. Nothing held is ever pushed out. */
  async hold(region: string, recordNo: string, data: Buffer, uploadedAt: Date | null = null): Promise<string | null> {
    const path = this.path(region, recordNo, true);
    const existing = await stat(path).catch(() => null);
    if (existing?.size === data.length) return path;
    if ((await this.heldBytes()) + data.length > this.holdLimit) return null;
    return this.write(path, data, uploadedAt);
  }

  /** Removes what was held of a match that has been understood since; whether there was anything. */
  async dropHeld(region: string, recordNo: string): Promise<boolean> {
    const path = this.path(region, recordNo, true);
    if (!(await stat(path).catch(() => null))) return false;
    await this.remove(path);
    return true;
  }

  /** Takes a file out of the held ones. */
  async release(region: string, recordNo: string, held: string): Promise<string> {
    const path = this.path(region, recordNo);
    await mkdir(dirname(path), { recursive: true });
    await rename(held, path);
    return path;
  }

  /**
   * Removes the replays older than `maxAgeMs`, then the oldest of the rest beyond `maxBytes`. Those in `keep` stay
   * and take no room of the others; the favourites are never looked at and the held ones have rules of their own. Returns what was removed.
   */
  async purge(maxAgeMs: number, maxBytes: number, keep: Set<string>, now = Date.now()): Promise<string[]> {
    const names = await readdir(this.dir, { recursive: true }).catch(() => []);
    // Halves of copies left by a process that was killed.
    for (const name of names.filter((n) => n.endsWith('.part'))) {
      const path = join(this.dir, name);
      const info = await stat(path).catch(() => null);
      if (info && now - info.ctimeMs > PART_MS) await this.remove(path);
    }
    const found = await Promise.all(
      names
        .filter((name) => name.endsWith('.repz'))
        .map((name) => join(this.dir, name))
        .filter((path) => !this.isHeld(path) && !path.startsWith(this.favorites) && !keep.has(path))
        // The change time is when the file was put here; its modification time is the match's.
        .map(async (path) => ({ path, info: await stat(path).catch(() => null) })),
    );
    const newest = found.flatMap(({ path, info }) => (info ? [{ path, size: info.size, since: info.ctimeMs }] : []));
    newest.sort((a, b) => b.since - a.since);
    const removed: string[] = [];
    let bytes = 0;
    for (const file of newest) {
      bytes += file.size;
      if (now - file.since <= maxAgeMs && bytes <= maxBytes) continue;
      await this.remove(file.path);
      removed.push(file.path);
    }
    return removed;
  }

  async remove(path: string): Promise<void> {
    await unlink(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}
