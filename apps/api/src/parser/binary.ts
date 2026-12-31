/** Null-terminated UTF-16LE string in a fixed-size field. */
export function wstr(buf: Buffer, at: number, length = 62): string {
  return buf.toString('utf16le', at, at + length).split('\0')[0]!;
}

/** Millisecond timestamps and ids are u64 on disk but always fit a double. */
export function u64(buf: Buffer, at: number): number {
  return Number(buf.readBigUInt64LE(at));
}
