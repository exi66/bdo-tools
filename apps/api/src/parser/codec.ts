// Records inside a .repz: 256-byte text header with the decoded size, then ICE(QuickLZ(data)).

const MAX_DECODED = 64 * 1024 * 1024;

// ICE level 0 (8 rounds), decryption only. Same key as BDO PAZ archives.
const KEY = Buffer.from('51F30F1104246A00', 'hex');
const SMOD = [
  [333, 313, 505, 369],
  [379, 375, 319, 391],
  [361, 445, 451, 397],
  [397, 425, 395, 505],
];
const SXOR = [
  [0x83, 0x85, 0x9b, 0xcd],
  [0xcc, 0xa7, 0xad, 0x41],
  [0x4b, 0x2e, 0xd4, 0x33],
  [0xea, 0xcb, 0x2e, 0x04],
];
const PBOX = [
  1, 0x80, 0x400, 0x2000, 0x80000, 0x200000, 0x1000000, 0x40000000, 8, 0x20, 0x100, 0x4000, 0x10000, 0x800000,
  0x4000000, 0x20000000, 4, 0x10, 0x200, 0x8000, 0x20000, 0x400000, 0x8000000, 0x10000000, 2, 0x40, 0x800, 0x1000,
  0x40000, 0x100000, 0x2000000, 0x80000000,
];

function gfMult(a: number, b: number, m: number): number {
  let r = 0;
  while (b) {
    if (b & 1) r ^= a;
    a <<= 1;
    b >>= 1;
    if (a >= 256) a ^= m;
  }
  return r;
}

function gfExp7(x: number, m: number): number {
  if (!x) return 0;
  let r = x;
  for (let i = 0; i < 6; i++) r = gfMult(x, r, m);
  return r;
}

function perm(x: number): number {
  let r = 0;
  for (let i = 0; i < 32; i++) if ((x >>> i) & 1) r |= PBOX[i]!;
  return r >>> 0;
}

const SBOX: Uint32Array[] = [0, 1, 2, 3].map((b) => {
  const table = new Uint32Array(1024);
  for (let i = 0; i < 1024; i++) {
    const col = (i >>> 1) & 0xff;
    const row = (i & 1) | ((i & 0x200) >>> 8);
    table[i] = perm((gfExp7(col ^ SXOR[b]![row]!, SMOD[b]![row]!) << (24 - 8 * b)) >>> 0);
  }
  return table;
});

const SCHEDULE: number[][] = (() => {
  const kb = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) kb[3 - i] = (KEY[i * 2]! << 8) | KEY[i * 2 + 1]!;
  return [0, 1, 2, 3, 2, 1, 3, 0].map((kr) => {
    const sk = [0, 0, 0];
    for (let j = 0; j < 15; j++) {
      for (let k = 0; k < 4; k++) {
        const idx = (kr + k) & 3;
        const bit = kb[idx]! & 1;
        sk[j % 3] = ((sk[j % 3]! << 1) | bit) >>> 0;
        kb[idx] = (kb[idx]! >>> 1) | ((bit ^ 1) << 15);
      }
    }
    return sk;
  });
})();

function round(p: number, sk: number[]): number {
  const tl = ((p >>> 16) & 0x3ff) | (((p >>> 14) | (p << 18)) & 0xffc00);
  const tr = (p & 0x3ff) | ((p << 2) & 0xffc00);
  let al = sk[2]! & (tl ^ tr);
  const ar = al ^ tr ^ sk[1]!;
  al ^= tl ^ sk[0]!;
  return (SBOX[0]![al >>> 10]! | SBOX[1]![al & 0x3ff]! | SBOX[2]![ar >>> 10]! | SBOX[3]![ar & 0x3ff]!) >>> 0;
}

export function iceDecrypt(data: Buffer): Buffer {
  const out = Buffer.alloc(data.length - (data.length % 8));
  for (let pos = 0; pos < out.length; pos += 8) {
    let l = data.readUInt32BE(pos);
    let r = data.readUInt32BE(pos + 4);
    for (let i = 7; i > 0; i -= 2) {
      l ^= round(r, SCHEDULE[i]!);
      r ^= round(l, SCHEDULE[i - 1]!);
    }
    out.writeUInt32BE(r >>> 0, pos);
    out.writeUInt32BE(l >>> 0, pos + 4);
  }
  return out;
}

export function qlzDecompress(src: Buffer): Buffer {
  const flags = src[0]!;
  const long = (flags & 2) !== 0;
  const size = long ? src.readUInt32LE(5) : src[2]!;
  let i = long ? 9 : 3;
  if (size > MAX_DECODED) throw new Error(`QuickLZ: declared size ${size} is too large`);
  if (!(flags & 1)) {
    if (i + size > src.length) throw new Error('QuickLZ: truncated stored block');
    return src.subarray(i, i + size);
  }
  const s = Buffer.concat([src, Buffer.alloc(8)]);
  const d = Buffer.alloc(size);
  let n = 0;
  let control = 1;
  while (n < size) {
    if (control === 1) {
      control = s.readUInt32LE(i);
      i += 4;
    }
    if (control & 1) {
      const v = s.readUInt32LE(i);
      let off: number;
      let len: number;
      let step: number;
      if ((v & 3) === 0) [off, len, step] = [(v & 0xff) >>> 2, 3, 1];
      else if ((v & 2) === 0) [off, len, step] = [(v & 0xffff) >>> 2, 3, 2];
      else if ((v & 1) === 0) [off, len, step] = [(v & 0xffff) >>> 6, ((v >>> 2) & 15) + 3, 2];
      else if ((v & 127) !== 3) [off, len, step] = [(v >>> 7) & 0x1ffff, ((v >>> 2) & 31) + 2, 3];
      else [off, len, step] = [v >>> 15, ((v >>> 7) & 255) + 3, 4];
      i += step;
      if (off === 0 || off > n || n + len > size) throw new Error('QuickLZ: corrupt back-reference');
      for (let k = 0; k < len; k++, n++) d[n] = d[n - off]!;
    } else {
      d[n++] = s[i++]!;
    }
    control >>>= 1;
  }
  return d;
}

export function decodeRecord(raw: Buffer): Buffer {
  const size = Number(raw.subarray(0, 256).toString('latin1').split('\0')[0]);
  const data = qlzDecompress(iceDecrypt(raw.subarray(256)));
  if (data.length !== size) throw new Error(`decoded size mismatch: ${data.length} != ${size}`);
  return data;
}
