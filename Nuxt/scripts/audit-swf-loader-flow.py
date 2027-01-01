# Adapted from Gleidison Carvalho's decompile_loading_methods.py
# https://github.com/Gleidisonjr/ddtank-reverse-engineering
# Copyright (c) 2026 Gleidison Carvalho. MIT License:
# Permission is hereby granted, free of charge, to any person obtaining a copy
# of this software and associated documentation files (the "Software"), to deal
# in the Software without restriction, including without limitation the rights
# to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
# copies of the Software, and to permit persons to whom the Software is
# furnished to do so, subject to the following conditions:
# The above copyright notice and this permission notice shall be included in all
# copies or substantial portions of the Software.
# THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
# IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
# FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
# AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
# LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
# OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN IT.
#
# This probe only disassembles the original Loading.swf; it does not modify it.

import zlib
import lzma
import struct
import sys
from pathlib import Path

REPOSITORY_ROOT = Path(__file__).resolve().parents[2]
SWF_NAME = sys.argv[1] if len(sys.argv) > 1 else 'Loading.swf'
SWF_PATH = REPOSITORY_ROOT / 'Source Flash' / 'FlashSV1' / SWF_NAME
print(f"Inspecting {SWF_PATH.relative_to(REPOSITORY_ROOT)}")

with SWF_PATH.open('rb') as f:
    data = f.read()

signature = data[:3]
if signature == b'CWS':
    body = zlib.decompress(data[8:])
elif signature == b'FWS':
    body = data[8:]
elif signature == b'ZWS':
    if len(data) < 17:
        raise SystemExit('Invalid ZWS header: missing LZMA properties')
    properties = data[12:17]
    property_byte = properties[0]
    if property_byte >= 9 * 5 * 5:
        raise SystemExit('Invalid ZWS LZMA property byte')
    lc = property_byte % 9
    remainder = property_byte // 9
    lp = remainder % 5
    pb = remainder // 5
    dictionary_size = struct.unpack('<I', properties[1:5])[0]
    filters = [{
        'id': lzma.FILTER_LZMA1,
        'dict_size': max(dictionary_size, 4096),
        'lc': lc,
        'lp': lp,
        'pb': pb,
    }]
    expected_body_length = struct.unpack('<I', data[4:8])[0] - 8
    body = lzma.decompress(data[17:], format=lzma.FORMAT_RAW, filters=filters)
    if len(body) != expected_body_length:
        raise SystemExit(f'ZWS length mismatch: expected {expected_body_length}, got {len(body)}')
else:
    raise SystemExit(f'Unsupported SWF signature: {signature!r}')

p = 0
nbits = body[0] >> 3
nbits_bytes = (5 + nbits * 4 + 7) // 8
p += nbits_bytes + 4

abc_blocks = []
while p < len(body) - 2:
    tag_code_len = struct.unpack('<H', body[p:p+2])[0]
    p += 2
    code = tag_code_len >> 6
    length = tag_code_len & 0x3F
    if length == 0x3F:
        length = struct.unpack('<I', body[p:p+4])[0]
        p += 4
    tag_data = body[p:p+length]
    p += length
    if code in (82, 72):
        abc_blocks.append(tag_data)

if not abc_blocks:
    raise SystemExit(f'No DoABC block found in {SWF_NAME}; SWF container decompression succeeded.')
abc = abc_blocks[0]
name_end = abc.find(b'\x00', 4)
abc_data = abc[name_end+1:]

def read_u30(buf, idx):
    res = 0
    shift = 0
    while True:
        b = buf[idx]
        idx += 1
        res |= (b & 0x7F) << shift
        if not (b & 0x80):
            break
        shift += 7
    return res, idx

pos = 4
int_count, pos = read_u30(abc_data, pos)
for _ in range(1, int_count):
    _, pos = read_u30(abc_data, pos)

uint_count, pos = read_u30(abc_data, pos)
for _ in range(1, uint_count):
    _, pos = read_u30(abc_data, pos)

double_count, pos = read_u30(abc_data, pos)
if double_count > 0:
    pos += (double_count - 1) * 8

string_count, pos = read_u30(abc_data, pos)
strings = ['']
for _ in range(1, string_count):
    slen, pos = read_u30(abc_data, pos)
    s = abc_data[pos:pos+slen].decode('utf-8', errors='ignore')
    pos += slen
    strings.append(s)

namespace_count, pos = read_u30(abc_data, pos)
namespaces = [None]
for _ in range(1, namespace_count):
    kind = abc_data[pos]
    pos += 1
    name_idx, pos = read_u30(abc_data, pos)
    namespaces.append((kind, strings[name_idx] if name_idx < len(strings) else ''))

ns_set_count, pos = read_u30(abc_data, pos)
for _ in range(1, ns_set_count):
    count, pos = read_u30(abc_data, pos)
    for _ in range(count):
        _, pos = read_u30(abc_data, pos)

multiname_count, pos = read_u30(abc_data, pos)
multinames = [None]
for _ in range(1, multiname_count):
    kind = abc_data[pos]
    pos += 1
    if kind in (0x07, 0x0D): # QName
        ns, pos = read_u30(abc_data, pos)
        name, pos = read_u30(abc_data, pos)
        multinames.append(f"{namespaces[ns][1]}::{strings[name]}")
    elif kind in (0x09, 0x0E): # Multiname
        name, pos = read_u30(abc_data, pos)
        ns_set, pos = read_u30(abc_data, pos)
        multinames.append(f"{strings[name]}")
    elif kind in (0x0F, 0x10): # RTQName, RTQNameA
        name, pos = read_u30(abc_data, pos)
        multinames.append(strings[name] if name < len(strings) else f"name_{name}")
    elif kind in (0x11, 0x12): # RTQNameL, RTQNameLA
        multinames.append("*")
    elif kind in (0x1B, 0x1C): # MultinameL, MultinameLA
        ns_set, pos = read_u30(abc_data, pos)
        multinames.append("*")
    elif kind == 0x1D: # TypeName
        base_name, pos = read_u30(abc_data, pos)
        param_count, pos = read_u30(abc_data, pos)
        params = []
        for _ in range(param_count):
            param, pos = read_u30(abc_data, pos)
            params.append(param)
        multinames.append(f"TypeName_{base_name}")
    else:
        multinames.append(f"kind_{kind}")

# Methods
method_count, pos = read_u30(abc_data, pos)
methods = []
for m in range(method_count):
    param_count, pos = read_u30(abc_data, pos)
    return_type, pos = read_u30(abc_data, pos)
    for _ in range(param_count):
        _, pos = read_u30(abc_data, pos)
    name_idx, pos = read_u30(abc_data, pos)
    flags = abc_data[pos]
    pos += 1
    if flags & 0x08: # HAS_OPTIONAL
        opt_count, pos = read_u30(abc_data, pos)
        for _ in range(opt_count):
            _, pos = read_u30(abc_data, pos)
            pos += 1 # option kind is a U8
    if flags & 0x80: # HAS_PARAM_NAMES
        for _ in range(param_count):
            _, pos = read_u30(abc_data, pos)
    methods.append(strings[name_idx] if name_idx < len(strings) else f"m_{m}")

# Metadata
metadata_count, pos = read_u30(abc_data, pos)
for _ in range(metadata_count):
    _, pos = read_u30(abc_data, pos)
    item_count, pos = read_u30(abc_data, pos)
    for _ in range(item_count): # keys
        _, pos = read_u30(abc_data, pos)
    for _ in range(item_count): # values
        _, pos = read_u30(abc_data, pos)

# Traits helper
def read_traits(p):
    tcount, p = read_u30(abc_data, p)
    traits = []
    for _ in range(tcount):
        tname, p = read_u30(abc_data, p)
        tkind = abc_data[p]
        p += 1
        kind_id = tkind & 0x0F
        if kind_id in (0, 6): # Slot, Const
            _, p = read_u30(abc_data, p)
            type_name, p = read_u30(abc_data, p)
            val_idx, p = read_u30(abc_data, p)
            if val_idx != 0:
                p += 1 # val_kind
        elif kind_id in (1, 2, 3): # Method, Getter, Setter
            disp_id, p = read_u30(abc_data, p)
            method_idx, p = read_u30(abc_data, p)
            traits.append((multinames[tname] if tname < len(multinames) else tname, method_idx))
        elif kind_id == 4: # Class
            _, p = read_u30(abc_data, p)
            _, p = read_u30(abc_data, p)
        elif kind_id == 5: # Function
            _, p = read_u30(abc_data, p)
            _, p = read_u30(abc_data, p)
        if (tkind >> 4) & 0x04: # Metadata
            mcount, p = read_u30(abc_data, p)
            for _ in range(mcount):
                _, p = read_u30(abc_data, p)
    return traits, p

# Instances
class_count, pos = read_u30(abc_data, pos)
print(f"Class count: {class_count}")
instance_traits = []
for c in range(class_count):
    name_idx, pos = read_u30(abc_data, pos)
    super_idx, pos = read_u30(abc_data, pos)
    flags = abc_data[pos]
    pos += 1
    if flags & 0x08: # ProtectedNS
        _, pos = read_u30(abc_data, pos)
    intf_count, pos = read_u30(abc_data, pos)
    for _ in range(intf_count):
        _, pos = read_u30(abc_data, pos)
    iinit, pos = read_u30(abc_data, pos)
    tr, pos = read_traits(pos)
    instance_traits.append((multinames[name_idx] if name_idx < len(multinames) else name_idx, iinit, tr))

for c in range(class_count):
    cinit, pos = read_u30(abc_data, pos)
    ctr, pos = read_traits(pos)

# Scripts
script_count, pos = read_u30(abc_data, pos)
for _ in range(script_count):
    _, pos = read_u30(abc_data, pos)
    str_list, pos = read_traits(pos)

# Method bodies
body_count, pos = read_u30(abc_data, pos)
print(f"Body count: {body_count}")
for multiname_index, multiname_value in enumerate(multinames):
    if any(term.lower() in (multiname_value or '').lower() for term in ['IsFirst', 'NickName', 'Sex', 'Item', 'Result']):
        print(f"Multiname[{multiname_index}] = {multiname_value}")
def read_s24(code, index):
    value = code[index] | (code[index + 1] << 8) | (code[index + 2] << 16)
    if value & 0x800000:
        value -= 0x1000000
    return value, index + 3

def disassemble_method(code):
    instructions = []
    cp = 0
    one_u30 = {
        0x04, 0x05, 0x06, 0x08, 0x25, 0x2C, 0x2D, 0x2E, 0x2F, 0x31,
        0x40, 0x41, 0x42, 0x49, 0x53, 0x55, 0x56, 0x58, 0x59, 0x5A,
        0x5D, 0x5E, 0x5F, 0x60, 0x61, 0x62, 0x63, 0x66, 0x68,
        0x69, 0x6A, 0x6B, 0x6C, 0x6D, 0x6E, 0x6F, 0x80, 0x86,
        0xB2, 0xC2, 0xC3, 0xF0, 0xF1, 0xF2
    }
    two_u30 = {0x43, 0x44, 0x45, 0x46, 0x4A, 0x4C, 0x4D, 0x4E, 0x4F}
    property_ops = {0x04, 0x05, 0x5D, 0x5E, 0x5F, 0x60, 0x61, 0x66, 0x68, 0x69, 0x6A, 0x6B, 0x6C, 0x6D, 0x6E, 0x6F}
    call_ops = {0x43, 0x44, 0x45, 0x46, 0x4A, 0x4C, 0x4D, 0x4E, 0x4F}

    while cp < len(code):
        instruction_start = cp
        op = code[cp]
        cp += 1
        description = None

        if op == 0x2C:
            index, cp = read_u30(code, cp)
            value = strings[index] if index < len(strings) else f"str_{index}"
            description = f"pushstring '{value}'"
        elif op in property_ops:
            index, cp = read_u30(code, cp)
            value = multinames[index] if index < len(multinames) else f"multi_{index}"
            names = {
                0x04: "getsuper", 0x05: "setsuper", 0x5D: "findpropstrict",
                0x5E: "findproperty", 0x5F: "finddef", 0x60: "getlex",
                0x61: "setproperty", 0x66: "getproperty", 0x68: "initproperty",
                0x69: "getsuper", 0x6A: "deleteproperty", 0x6B: "setsuper",
                0x6C: "getslot", 0x6D: "setslot", 0x6E: "getglobalslot",
                0x6F: "setglobalslot"
            }
            description = f"{names[op]} {value}"
        elif op in call_ops:
            index, cp = read_u30(code, cp)
            argc, cp = read_u30(code, cp)
            value = multinames[index] if index < len(multinames) else f"multi_{index}"
            names = {
                0x43: "callmethod", 0x44: "callstatic", 0x45: "callsuper",
                0x46: "callproperty", 0x4A: "constructprop",
                0x4C: "callproplex", 0x4D: "callinterface",
                0x4E: "callsupervoid", 0x4F: "callpropvoid"
            }
            description = f"{names[op]} {value}(argc={argc})"
        elif op in one_u30:
            operand, cp = read_u30(code, cp)
            names = {
                0x06: "dxns", 0x08: "kill", 0x25: "pushshort", 0x2D: "pushint",
                0x2E: "pushuint", 0x2F: "pushdouble", 0x31: "pushnamespace",
                0x40: "newfunction", 0x41: "call", 0x42: "construct",
                0x49: "constructsuper", 0x53: "applytype", 0x55: "newobject",
                0x56: "newarray", 0x58: "newclass", 0x59: "getdescendants",
                0x5A: "newcatch", 0x62: "getlocal", 0x63: "setlocal",
                0x80: "coerce", 0x86: "astype", 0xB2: "istype",
                0xC2: "inclocal_i", 0xC3: "declocal_i",
                0xF0: "debugline", 0xF1: "debugfile", 0xF2: "bkptline"
            }
            if op in names:
                description = f"{names[op]} {operand}"
        elif op == 0x24:
            value = code[cp]
            cp += 1
            description = f"pushbyte {value}"
        elif op == 0x65:
            value = code[cp]
            cp += 1
            description = f"getscopeobject {value}"
        elif op == 0x32:
            first, cp = read_u30(code, cp)
            second, cp = read_u30(code, cp)
            description = f"hasnext2 {first}, {second}"
        elif op in range(0x0C, 0x1B):
            displacement, cp = read_s24(code, cp)
            branch_names = {
                0x0C: "ifnlt", 0x0D: "ifnle", 0x0E: "ifngt", 0x0F: "ifnge",
                0x10: "jump", 0x11: "iftrue", 0x12: "iffalse", 0x13: "ifeq",
                0x14: "ifne", 0x15: "iflt", 0x16: "ifle", 0x17: "ifgt",
                0x18: "ifge", 0x19: "ifstricteq", 0x1A: "ifstrictne"
            }
            description = f"{branch_names[op]} {displacement}"
        elif op == 0x1B:
            default, cp = read_s24(code, cp)
            case_count, cp = read_u30(code, cp)
            cp += (case_count + 1) * 3
            description = f"lookupswitch cases={case_count} default={default}"
        elif op == 0xEF:
            debug_type = code[cp]
            cp += 1
            index, cp = read_u30(code, cp)
            register = code[cp]
            cp += 1
            extra, cp = read_u30(code, cp)
            description = f"debug type={debug_type} index={index} reg={register} extra={extra}"
        elif op in (0x47, 0x48):
            description = "returnvoid" if op == 0x47 else "returnvalue"
        elif op in (0xA0, 0xA1, 0xA2, 0xA3, 0xA4, 0xA5, 0xA6, 0xA7, 0xA8, 0xA9, 0xAA, 0xAB, 0xAC, 0xAD, 0xAE, 0xAF, 0xB0, 0xB1):
            arithmetic_names = {
                0xA0: "add", 0xA1: "subtract", 0xA2: "multiply", 0xA3: "divide",
                0xA4: "modulo", 0xA5: "lshift", 0xA6: "rshift", 0xA7: "urshift",
                0xA8: "bitand", 0xA9: "bitor", 0xAA: "bitxor", 0xAB: "equals",
                0xAC: "strictequals", 0xAD: "lessthan", 0xAE: "lessequals",
                0xAF: "greaterthan", 0xB0: "greaterequals", 0xB1: "instanceof"
            }
            description = arithmetic_names[op]
        elif op in (0x01, 0x02, 0x03, 0x07, 0x09, 0x1C, 0x1D, 0x20, 0x21, 0x26, 0x27, 0x28, 0x29, 0x2A, 0x2B,
                    0x30, 0x57, 0x64, 0x70, 0x71, 0x72, 0x73, 0x74, 0x75,
                    0x76, 0x77, 0x78, 0x82, 0x83, 0x85, 0x87, 0x88, 0x89, 0x90, 0x91,
                    0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0xA0, 0xA1, 0xA2,
                    0xB3, 0xC4, 0xC5,
                    0xC6, 0xC7, 0xD0, 0xD1, 0xD2, 0xD3, 0xD4, 0xD5, 0xD6,
                    0xD7, 0xF3):
            pass
        else:
            instructions.append((instruction_start, f"UNKNOWN_OPCODE_0x{op:02x}"))
            break

        if description:
            instructions.append((instruction_start, description))

    return instructions

for b in range(body_count):
    method_idx, pos = read_u30(abc_data, pos)
    max_stack, pos = read_u30(abc_data, pos)
    local_count, pos = read_u30(abc_data, pos)
    init_scope_depth, pos = read_u30(abc_data, pos)
    max_scope_depth, pos = read_u30(abc_data, pos)
    code_len, pos = read_u30(abc_data, pos)
    code = abc_data[pos:pos+code_len]
    pos += code_len
    exc_count, pos = read_u30(abc_data, pos)
    for _ in range(exc_count):
        _, pos = read_u30(abc_data, pos)
        _, pos = read_u30(abc_data, pos)
        _, pos = read_u30(abc_data, pos)
        _, pos = read_u30(abc_data, pos)
        _, pos = read_u30(abc_data, pos)
    body_traits, pos = read_traits(pos)

    m_name = methods[method_idx] if method_idx < len(methods) else f"m_{method_idx}"
    trait_names = []
    for cname, iinit, traits in instance_traits:
        if iinit == method_idx:
            trait_names.append(f"{cname}::constructor")
        for tname, midx in traits:
            if midx == method_idx:
                trait_names.append(f"{cname}::{tname}")

    label = "/".join(trait_names) if trait_names else m_name
    instructions = disassemble_method(code)
    relevant = any(key in label.lower() for key in ['config', 'init', 'select', 'login', 'load', 'create'])
    relevant = relevant or any(any(term in instruction.lower() for term in [
        'createlogin', 'loginselectlist', 'ddt_loading', 'normalluncher',
        'registerluncher', 'lunch('
    ]) for _, instruction in instructions)

    if relevant:
        print(f"\n=== Method {method_idx}: {label} (len={code_len}) ===")
        for instruction_offset, instruction in instructions:
            print(f"  [{instruction_offset:4d}] {instruction}")
