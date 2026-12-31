// A .repz looks like a ZIP (same local header signature) but has its own layout.
import { crc32, inflateSync } from 'node:zlib';

const SIGNATURE = 0x04034b50;
const HEADER = 38;
const MAX_ENTRY = 64 * 1024 * 1024;

export interface Entry {
  name: string;
  /** Inflates the entry and checks size and CRC32. */
  read(): Buffer;
}

export function readContainer(buf: Buffer): Map<string, Entry> {
  const entries = new Map<string, Entry>();
  let pos = 0;
  while (pos < buf.length) {
    if (pos + HEADER > buf.length || buf.readUInt32LE(pos) !== SIGNATURE) {
      throw new Error(`repz: bad entry header at offset ${pos}`);
    }
    const crc = buf.readUInt32LE(pos + 14);
    const packed = buf.readUInt32LE(pos + 18);
    const size = buf.readUInt32LE(pos + 22);
    const nameLength = buf.readUInt16LE(pos + 26);
    const start = pos + HEADER + nameLength;
    if (start + packed > buf.length || size > MAX_ENTRY) throw new Error(`repz: entry at ${pos} is out of bounds`);
    const name = buf.toString('utf8', pos + HEADER, start);
    const data = buf.subarray(start, start + packed);
    entries.set(name, {
      name,
      read() {
        const out = inflateSync(data, { maxOutputLength: MAX_ENTRY });
        if (out.length !== size || crc32(out) !== crc) throw new Error(`repz: ${name} is corrupt`);
        return out;
      },
    });
    pos = start + packed;
  }
  if (!entries.size) throw new Error('repz: empty container');
  return entries;
}
