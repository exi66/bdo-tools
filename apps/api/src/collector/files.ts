// Saved replays: <dir>/<region>/<match>.repz for those kept or waiting for a worker, and
// <dir>/hold/... for those the parser could not be trusted with, which may take only so much space.
import { mkdir, readdir, rename, stat, unlink, utimes, writeFile } from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';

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

  async remove(path: string): Promise<void> {
    await unlink(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}
