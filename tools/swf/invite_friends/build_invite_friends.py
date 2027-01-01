#!/usr/bin/env python3
"""Build the missing inviteFriends SWF library from the existing XML/AS3 contract.

The existing ActionScript owns all behaviour. This file supplies display assets only.
"""
from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path

OUT = Path("Source Flash/FlashSV1/ui/spain/swf/inviteFriends.swf")


def u16(n: int) -> bytes:
    return struct.pack("<H", n)


def u32(n: int) -> bytes:
    return struct.pack("<I", n)


def rect(xmin: int, xmax: int, ymin: int, ymax: int) -> bytes:
    vals = [xmin, xmax, ymin, ymax]
    n = max(1, max(abs(v).bit_length() + 1 for v in vals))
    bits = f"{n:05b}" + "".join(format(v & ((1 << n) - 1), f"0{n}b") for v in vals)
    bits += "0" * ((8 - len(bits) % 8) % 8)
    return int(bits, 2).to_bytes(len(bits) // 8, "big")


def tag(code: int, payload: bytes = b"") -> bytes:
    head = (code << 6) | (len(payload) if len(payload) < 63 else 63)
    return u16(head) + (payload if len(payload) < 63 else u32(len(payload)) + payload)


def pixel_asset(w: int, h: int, kind: str) -> bytes:
    out = bytearray()
    for y in range(h):
        for x in range(w):
            t = y / max(1, h - 1)
            if kind == "panel":
                edge = min(x, y, w - 1 - x, h - 1 - y)
                glow = max(0.0, 1.0 - edge / 18.0)
                r, g, b = int(34 + 22*t + 35*glow), int(23 + 13*t + 18*glow), int(17 + 8*t)
            elif kind in ("gold", "blue", "green", "red"):
                shine = 0.5 + 0.5 * math.sin((x / w) * math.pi)
                if kind == "gold":
                    r, g, b = int(130 + 90*shine), int(67 + 72*shine), int(18 + 25*shine)
                elif kind == "blue":
                    r, g, b = int(22 + 24*shine), int(62 + 55*shine), int(112 + 85*shine)
                elif kind == "green":
                    r, g, b = int(30 + 30*shine), int(92 + 60*shine), int(43 + 35*shine)
                else:
                    r, g, b = int(112 + 85*shine), int(35 + 30*shine), int(20 + 20*shine)
            else:
                r, g, b = 74, 43, 22
            if x < 3 or y < 3 or x >= w - 3 or y >= h - 3:
                r, g, b = min(255, r + 35), min(255, g + 27), min(255, b + 12)
            out.extend((255, r, g, b))  # opaque premultiplied ARGB
    return bytes(out)


def define_bitmap(cid: int, w: int, h: int, kind: str) -> bytes:
    payload = u16(cid) + bytes((5,)) + u16(w) + u16(h) + zlib.compress(pixel_asset(w, h, kind), 9)
    return tag(36, payload)  # DefineBitsLossless2


def define_movieclip(cid: int, child_bitmap_id: int) -> bytes:
    # Place the gold reward-available artwork inside a real MovieClip symbol.
    # MATRIX: no scale, no rotation, zero translation.
    place = bytes((0x06,)) + u16(1) + u16(child_bitmap_id) + b"\x00"
    timeline = tag(26, place) + tag(1) + tag(0)  # PlaceObject2, ShowFrame, End
    return tag(39, u16(cid) + u16(1) + timeline)  # DefineSprite


def main() -> None:
    # IDs 1..8 are the bitmap artwork; ID 9 is the MovieClip wrapper required
    # by InviteFriendItem.as (ComponentFactory.creat -> MovieClip).
    bitmap_assets = [
        (1, "inviteFriends.inviteFriendsMainBg", 560, 567, "panel"),
        (2, "inviteFriends.inviteFriendsMainView.clip", 96, 34, "gold"),
        (3, "inviteFriends.inviteFriendsMainView.fb", 96, 34, "blue"),
        (4, None, 128, 42, "gold"),
        (5, "inviteFriendsMainView.rewardBnt", 128, 42, "green"),
        (6, "inviteFriendsMainView.rewardBntOk", 128, 42, "red"),
        (7, "inviteFriendsMainView.okBnt", 128, 42, "gold"),
        (8, "inviteFriendsMainView.okBnt2", 128, 42, "blue"),
    ]
    tags = [tag(69, u32(0)), tag(9, bytes((20, 13, 8)))]  # FileAttributes, SetBackgroundColor
    exports = []
    for cid, name, w, h, kind in bitmap_assets:
        tags.append(define_bitmap(cid, w, h, kind))
        if name:
            exports.append((cid, name))
    tags.append(define_movieclip(9, 4))
    exports.append((9, "inviteFriendsMainView.rewardBntMc"))

    export_payload = bytearray(u16(len(exports)))
    for cid, name in exports:
        export_payload += u16(cid) + name.encode("utf-8") + b"\x00"
    tags.append(tag(56, bytes(export_payload)))  # ExportAssets
    tags.extend((tag(1), tag(0)))  # root ShowFrame, End

    body = rect(0, 560 * 20, 0, 567 * 20) + u16(24 * 256) + u16(1) + b"".join(tags)
    swf = b"FWS" + bytes((10,)) + u32(8 + len(body)) + body
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(swf)

    data = OUT.read_bytes()
    assert data[:3] == b"FWS" and struct.unpack("<I", data[4:8])[0] == len(data)
    assert b"inviteFriends.inviteFriendsMainBg\x00" in data
    assert b"inviteFriendsMainView.rewardBntMc\x00" in data
    assert any((struct.unpack("<H", t[:2])[0] >> 6) == 39 for t in tags)
    print(f"Built {OUT} ({len(data)} bytes; {len(exports)} exports; rewardBntMc is a MovieClip)")


if __name__ == "__main__":
    main()
