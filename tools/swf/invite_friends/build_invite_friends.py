#!/usr/bin/env python3
"""Build a self-contained inviteFriends.swf asset library without Adobe Flash tooling.

The SWF exports the bitmap symbols referenced by inviteFriends.xml. Behaviour remains
in the existing ActionScript classes; this file reconstructs the missing visual library.
"""
from __future__ import annotations
import math
import struct
import zlib
from pathlib import Path

OUT = Path("Source Flash/FlashSV1/ui/spain/swf/inviteFriends.swf")

def u16(n): return struct.pack("<H", n)
def u32(n): return struct.pack("<I", n)

def rect(xmin, xmax, ymin, ymax):
    vals = [xmin, xmax, ymin, ymax]
    n = max(1, max((abs(v).bit_length() + 1) for v in vals))
    bits = f"{n:05b}" + "".join(format(v & ((1 << n)-1), f"0{n}b") for v in vals)
    bits += "0" * ((8 - len(bits) % 8) % 8)
    return int(bits, 2).to_bytes(len(bits)//8, "big")

def tag(code, payload=b""):
    head = (code << 6) | (len(payload) if len(payload) < 63 else 63)
    return u16(head) + (payload if len(payload) < 63 else u32(len(payload)) + payload)

def pixel_asset(w, h, kind):
    out = bytearray()
    for y in range(h):
        for x in range(w):
            t = y / max(1, h-1)
            if kind == "panel":
                edge = min(x, y, w-1-x, h-1-y)
                glow = max(0.0, 1.0-edge/18.0)
                r = int(34 + 22*t + 35*glow); g = int(23 + 13*t + 18*glow); b = int(17 + 8*t)
            elif kind == "gold":
                shine = 0.5 + 0.5*math.sin((x/w)*math.pi)
                r,g,b = int(130+90*shine), int(67+72*shine), int(18+25*shine)
            elif kind == "blue":
                shine = 0.5 + 0.5*math.sin((x/w)*math.pi)
                r,g,b = int(22+24*shine), int(62+55*shine), int(112+85*shine)
            elif kind == "green":
                shine = 0.5 + 0.5*math.sin((x/w)*math.pi)
                r,g,b = int(30+30*shine), int(92+60*shine), int(43+35*shine)
            elif kind == "red":
                shine = 0.5 + 0.5*math.sin((x/w)*math.pi)
                r,g,b = int(112+85*shine), int(35+30*shine), int(20+20*shine)
            else:
                r,g,b = 74, 43, 22
            # Subtle inset border and corner shading.
            if x < 3 or y < 3 or x >= w-3 or y >= h-3:
                r,g,b = min(255,r+35), min(255,g+27), min(255,b+12)
            out.extend((255, r, g, b))  # premultiplied ARGB, opaque
    return bytes(out)

def define_bitmap(cid, w, h, kind):
    raw = pixel_asset(w, h, kind)
    payload = u16(cid) + bytes((5,)) + u16(w) + u16(h) + zlib.compress(raw, 9)
    return tag(36, payload)

def main():
    # Export names must match the resourceLink/backStyle names in inviteFriends.xml.
    assets = [
        ("inviteFriends.inviteFriendsMainBg", 560, 567, "panel"),
        ("inviteFriends.inviteFriendsMainView.clip", 96, 34, "gold"),
        ("inviteFriends.inviteFriendsMainView.fb", 96, 34, "blue"),
        ("inviteFriendsMainView.rewardBntMc", 128, 42, "gold"),
        ("inviteFriendsMainView.rewardBnt", 128, 42, "green"),
        ("inviteFriendsMainView.rewardBntOk", 128, 42, "red"),
        ("inviteFriendsMainView.okBnt", 128, 42, "gold"),
        ("inviteFriendsMainView.okBnt2", 128, 42, "blue"),
    ]
    tags = [tag(69, u32(0))]  # FileAttributes
    tags.append(tag(9, bytes((20, 13, 8))))
    exports = bytearray(u16(len(assets)))
    for cid, (name, w, h, kind) in enumerate(assets, 1):
        tags.append(define_bitmap(cid, w, h, kind))
        encoded = name.encode("utf-8") + b"\0"
        exports += u16(cid) + encoded
    tags.append(tag(56, bytes(exports)))  # ExportAssets
    tags.extend((tag(1), tag(0)))         # ShowFrame, End
    body = rect(0, 560*20, 0, 567*20) + u16(24*256) + u16(1) + b"".join(tags)
    swf = b"FWS" + bytes((10,)) + u32(8 + len(body)) + body
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(swf)
    # Structural sanity checks before the workflow is allowed to commit it.
    data = OUT.read_bytes()
    assert data[:3] == b"FWS" and struct.unpack("<I", data[4:8])[0] == len(data)
    assert data.count(b"inviteFriends") >= 1
    print(f"Built {OUT} ({len(data)} bytes; {len(assets)} exported symbols)")

if __name__ == "__main__":
    main()
