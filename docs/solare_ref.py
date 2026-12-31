#!/usr/bin/env python3
"""Reference parser for Black Desert Arena of Solare replays (.repz). See SPEC.md.

Usage: python solare_ref.py <file.repz>     (Python 3.9+, standard library only)
"""
import json
import struct
import sys
import zlib

# ---------------------------------------------------------------- ICE (level 0, decrypt only)

KEY = bytes.fromhex("51F30F1104246A00")
SMOD = ((333, 313, 505, 369), (379, 375, 319, 391), (361, 445, 451, 397), (397, 425, 395, 505))
SXOR = ((0x83, 0x85, 0x9B, 0xCD), (0xCC, 0xA7, 0xAD, 0x41), (0x4B, 0x2E, 0xD4, 0x33), (0xEA, 0xCB, 0x2E, 0x04))
PBOX = (
    0x1, 0x80, 0x400, 0x2000, 0x80000, 0x200000, 0x1000000, 0x40000000,
    0x8, 0x20, 0x100, 0x4000, 0x10000, 0x800000, 0x4000000, 0x20000000,
    0x4, 0x10, 0x200, 0x8000, 0x20000, 0x400000, 0x8000000, 0x10000000,
    0x2, 0x40, 0x800, 0x1000, 0x40000, 0x100000, 0x2000000, 0x80000000,
)


def _gf_mult(a, b, m):
    r = 0
    while b:
        if b & 1:
            r ^= a
        a <<= 1
        b >>= 1
        if a >= 256:
            a ^= m
    return r


def _gf_exp7(x, m):
    if not x:
        return 0
    r = x
    for _ in range(6):
        r = _gf_mult(x, r, m)
    return r


def _sbox(box, i):
    col = (i >> 1) & 0xFF
    row = (i & 1) | ((i & 0x200) >> 8)
    x = _gf_exp7(col ^ SXOR[box][row], SMOD[box][row]) << (24 - 8 * box)
    return sum(PBOX[bit] for bit in range(32) if x >> bit & 1)


def _schedule(key):
    kb = [0] * 4
    for i in range(4):
        kb[3 - i] = key[i * 2] << 8 | key[i * 2 + 1]
    rounds = []
    for rotation in (0, 1, 2, 3, 2, 1, 3, 0):
        sk = [0, 0, 0]
        for j in range(15):
            for k in range(4):
                index = (rotation + k) & 3
                bit = kb[index] & 1
                sk[j % 3] = (sk[j % 3] << 1 | bit) & 0xFFFFFFFF
                kb[index] = kb[index] >> 1 | (bit ^ 1) << 15
        rounds.append(sk)
    return rounds


S = [[_sbox(box, i) for i in range(1024)] for box in range(4)]
K = _schedule(KEY)


def _f(p, sk):
    tl = ((p >> 16) & 0x3FF) | (((p >> 14) | (p << 18)) & 0xFFC00)
    tr = (p & 0x3FF) | ((p << 2) & 0xFFC00)
    al = sk[2] & (tl ^ tr)
    ar = al ^ tr ^ sk[1]
    al ^= tl ^ sk[0]
    return S[0][al >> 10] | S[1][al & 0x3FF] | S[2][ar >> 10] | S[3][ar & 0x3FF]


def ice_decrypt(data):
    out = bytearray()
    for left, right in struct.iter_unpack(">II", data[: len(data) // 8 * 8]):
        for i in (7, 5, 3, 1):
            left ^= _f(right, K[i])
            right ^= _f(left, K[i - 1])
        out += struct.pack(">II", right, left)
    return bytes(out)


# ---------------------------------------------------------------- QuickLZ 1.5, level 1 or 3


def qlz_decompress(src):
    flags = src[0]
    if flags & 2:
        size, i = struct.unpack_from("<I", src, 5)[0], 9
    else:
        size, i = src[2], 3
    if size > 64 * 1024 * 1024:
        raise ValueError("declared size is too large")
    if not flags & 1:
        return bytes(src[i : i + size])
    src = bytes(src) + bytes(8)
    out = bytearray()
    control = 1
    while len(out) < size:
        if control == 1:
            control = struct.unpack_from("<I", src, i)[0]
            i += 4
        if control & 1:
            v = struct.unpack_from("<I", src, i)[0]
            if v & 3 == 0:
                off, length, step = (v & 0xFF) >> 2, 3, 1
            elif v & 2 == 0:
                off, length, step = (v & 0xFFFF) >> 2, 3, 2
            elif v & 1 == 0:
                off, length, step = (v & 0xFFFF) >> 6, ((v >> 2) & 15) + 3, 2
            elif v & 127 != 3:
                off, length, step = (v >> 7) & 0x1FFFF, ((v >> 2) & 31) + 2, 3
            else:
                off, length, step = v >> 15, ((v >> 7) & 255) + 3, 4
            i += step
            if off == 0 or off > len(out):
                raise ValueError("corrupt back-reference")
            for _ in range(length):
                out.append(out[-off])
        else:
            out.append(src[i])
            i += 1
        control >>= 1
    return bytes(out)


# ---------------------------------------------------------------- container


def read_container(buf):
    """Returns {name: (crc32, size, deflated bytes)}."""
    entries = {}
    pos = 0
    while pos < len(buf):
        if buf[pos : pos + 4] != b"PK\x03\x04":
            raise ValueError(f"bad entry header at offset {pos}")
        crc, packed, size, name_length = struct.unpack_from("<IIIH", buf, pos + 14)
        start = pos + 38 + name_length
        if start + packed > len(buf):
            raise ValueError(f"entry at {pos} is out of bounds")
        entries[buf[pos + 38 : start].decode()] = (crc, size, buf[start : start + packed])
        pos = start + packed
    return entries


def unzip(entry):
    crc, size, packed = entry
    data = zlib.decompress(packed)
    if len(data) != size or zlib.crc32(data) != crc:
        raise ValueError("corrupt entry")
    return data


def decode_record(raw):
    """256-byte text header with the decoded size, then ICE(QuickLZ(data))."""
    size = int(raw[:256].split(b"\0")[0])
    data = qlz_decompress(ice_decrypt(raw[256:]))
    if len(data) != size:
        raise ValueError(f"decoded size mismatch: {len(data)} != {size}")
    return data


# ---------------------------------------------------------------- records


def u32(b, at):
    return struct.unpack_from("<I", b, at)[0]


def i32(b, at):
    return struct.unpack_from("<i", b, at)[0]


def u64(b, at):
    return struct.unpack_from("<Q", b, at)[0]


def wstr(b, at, length=62):
    return b[at : at + length].decode("utf-16le", "replace").split("\0")[0]


def parse_roster(b, entries):
    def is_player(at):
        return at + 192 <= len(b) and wstr(b, at) != "" and f"{u64(b, at + 78)}.rep" in entries

    players, at = [], 6
    while True:
        if not is_player(at):
            at += 16  # four floats after a team
            if not is_player(at):
                return players
        players.append({
            "nickname": wstr(b, at),
            "userNo": u64(b, at + 62),
            "replayId": u64(b, at + 78),
            "classRank": i32(b, at + 86),
            "rating": u32(b, at + 90),
            "rank2": i32(b, at + 94),
            "score2": u32(b, at + 98),
            "recovery": u32(b, at + 114),
            "ccApplied": u32(b, at + 118),
            "kills": u32(b, at + 142),
            "deaths": u32(b, at + 146),
            "damageTaken": u32(b, at + 150),
            "damageDone": u32(b, at + 154),
            "classType": b[at + 174],
            "skillBranch": b[at + 179],
            "team": b[at + 180],
        })
        at += 192


def parse_start_info(b):
    result = {}
    for at in range(12, len(b) - 1105, 1136):
        family = wstr(b, at + 62)
        if family:
            result[family] = {"characterName": wstr(b, at), "guildName": wstr(b, at + 1044) or None}
    return result


def parse_scores(b):
    """Cumulative score after each round; entry 0 (0:0) is skipped."""
    return [(b[8 + i * 16 + 8], b[8 + i * 16 + 9]) for i in range(1, u32(b, 4))]


def parse_timeline(b):
    events = []
    for i in range(u32(b, 4)):
        at = 8 + i * 144
        events.append({
            "type": u32(b, at),
            "killer": wstr(b, at + 4),
            "victim": wstr(b, at + 66),
            "atMs": u64(b, at + 128),
            "arg": u32(b, at + 136),
            "code": u32(b, at + 140),
        })
    return events


# Sections of a player file: tag -> record size. Every record starts with u64 time in ms.
SECTION_SIZE = {3: 72, 4: 16, 5: 16, 6: 32, 7: 16, 8: 40, 9: 48, 10: 24, 11: 16, 12: 16,
                13: 16, 14: 24, 15: 16, 20: 32, 25: 40, 31: 24, 33: 40}


def parse_player_file(b):
    """<replayId>.rep: trajectory and tagged sections (returned as raw records)."""
    count = u32(b, 5)
    trajectory = [struct.unpack_from("<Q4f", b, 9 + i * 24) for i in range(count)]  # t, x, y, z, heading
    pos = 9 + count * 24
    sections = {}
    while pos + 5 <= len(b):
        tag, count = b[pos], u32(b, pos + 1)
        if count and tag not in SECTION_SIZE:
            break  # a section whose record size is not known yet: nothing after it can be read
        size = SECTION_SIZE.get(tag, 0)
        pos += 5
        sections[tag] = [b[pos + i * size : pos + (i + 1) * size] for i in range(count)]
        pos += count * size
        if tag == 32:  # what follows is not decoded
            break
    return trajectory, sections


def parse(data):
    entries = read_container(data)

    def record(name):
        return decode_record(unzip(entries[name + ".rep"]))

    info = record("instanceInfo")
    players = parse_roster(info, entries)
    duration = u32(record("replayLength"), 4)
    starts = parse_start_info(record("StartInfo"))
    for p in players:
        p.update(starts.get(p["nickname"], {}))
    return {
        "gameVersion": u32(record("version"), 4),
        "durationMs": duration if duration < 0x80000000 else None,
        "date": info[1263:1279].decode("ascii", "replace"),  # server local time
        "roundDecidedMs": [u64(record("scoreinfo"), 8 + i * 16) for i in range(1, u32(record("scoreinfo"), 4))],
        "scores": parse_scores(record("scoreinfo")),
        "players": players,
        "events": parse_timeline(record("timeLineEvent")),
    }


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sys.stdout.reconfigure(encoding="utf-8")
    with open(sys.argv[1], "rb") as file:
        print(json.dumps(parse(file.read()), ensure_ascii=False, indent=2))
