#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""
Extract the EEPROM layout of every Anduril build target in one checkout.

For each target listed in MODELS this compiles ui/anduril/anduril.c the same
way bin/build.sh does, with DWARF debug info, then reads:

  * the layout of `struct Config` (field names, offsets, sizes, array dims)
  * the factory defaults (the initial value of `cfg` in .data)
  * enum types (aux patterns, aux colors, channel modes, strobe modes, ...)
  * per-channel flags from the `channels[]` table, when present
  * a set of preprocessor values (ramp size, EEPROM size, feature flags)

usage: extract.py <anduril checkout> <ref name> <out.json> [target ...]
"""
import concurrent.futures
import json
import os
import re
import subprocess
import sys
import tempfile

from elftools.elf.elffile import ELFFile

NUMERIC_MACROS = [
    'EEPROM_SIZE', 'EEPSIZE', 'EEP_START',   # EEPSIZE: the name before r2023-12-03
    'EEPROM_WL_BYTES', 'RAMP_SIZE',
    'RAMP_SMOOTH_FLOOR', 'RAMP_SMOOTH_CEIL', 'RAMP_DISCRETE_FLOOR',
    'RAMP_DISCRETE_CEIL', 'RAMP_DISCRETE_STEPS', 'SIMPLE_UI_FLOOR',
    'SIMPLE_UI_CEIL', 'SIMPLE_UI_STEPS', 'DEFAULT_LEVEL', 'MAX_1x7135',
    'NUM_CHANNEL_MODES', 'RGB_LED_NUM_COLORS', 'RGB_LED_NUM_PATTERNS',
    'MAX_THERM_CEIL', 'MIN_THERM_STEPDOWN', 'DEFAULT_THERM_CEIL',
    'AW2016_RAMP_LEVELS', 'NUM_STROBES', 'DEFAULT_2C_STYLE',
    'DEFAULT_MANUAL_MEMORY_TIMER', 'DEFAULT_AUTOLOCK_TIME',
    'DEFAULT_POST_OFF_VOLTAGE_SECONDS', 'TINT_RAMPING_CORRECTION',
    'DEFAULT_JUMP_START_LEVEL', 'DEFAULT_BIKING_LEVEL',
]


def find_target_dirs(repo):
    """map model number -> hw dir, from the `model` files"""
    out = {}
    for root, dirs, files in os.walk(os.path.join(repo, 'hw')):
        if 'model' in files and 'anduril.h' in files:
            with open(os.path.join(root, 'model')) as f:
                num = f.readline().strip()
            out.setdefault(num, os.path.relpath(root, repo))
    return out


def read_models(repo):
    rows = []
    for line in open(os.path.join(repo, 'MODELS')):
        p = line.split()
        if len(p) >= 3 and re.match(r'^[0-9a-fA-F]{4}$', p[0]):
            rows.append((p[0], p[1], p[2]))
    return rows


def mcu_flags(mcu):
    num = mcu.replace('attiny', '').replace('avr', '')
    if mcu == 'attiny1616':
        dfp = 'attiny1616'
    elif mcu.startswith('attiny'):
        dfp = 'attiny'
    else:
        dfp = 'avrdd'
    return num, dfp


LEGACY_DIR = os.path.join('spaghetti-monster', 'anduril')


def is_legacy(repo):
    """releases before r2023-12-03: flat spaghetti-monster/anduril/ tree, one cfg-*.h per light"""
    return (not os.path.exists(os.path.join(repo, 'MODELS'))
            and os.path.exists(os.path.join(repo, LEGACY_DIR, 'MODELS')))


def compile_target(repo, model, mcu, tdir, workdir, extra=()):
    num, dfp = mcu_flags(mcu)
    dfp_path = os.path.join(repo, 'arch', 'dfp', dfp)
    if is_legacy(repo):
        # as the old bin/build.sh did it, from spaghetti-monster/anduril/
        # (the cfg file sets MODEL_NUMBER itself)
        src_dir = os.path.join(repo, LEGACY_DIR)
        common = ['-mmcu=' + mcu, '-std=gnu99', '-fgnu89-inline',
                  '-fwhole-program', '-fshort-enums', '-DCFG_H=' + tdir,
                  '-DATTINY=' + num, '-I.', '-I..', '-I../..', '-I../../..']
    else:
        src_dir = repo
        common = ['-mmcu=' + mcu, '-std=gnu99', '-fgnu89-inline',
                  '-fwhole-program', '-fshort-enums',
                  '-DCFG_H=%s/anduril.h' % tdir, '-DMODEL_NUMBER="%s"' % model,
                  '-DMCUNAME=' + mcu, '-DMCU=0x' + num, '-DATTINY=' + num,
                  '-I', '.build', '-I', 'ui', '-I', 'hw', '-I.']
    main_c = 'anduril.c' if src_dir != repo else 'ui/anduril/anduril.c'
    if os.path.isdir(dfp_path):
        common += ['-B', '%s/gcc/dev/%s/' % (dfp_path, mcu),
                   '-I', '%s/include/' % dfp_path]
    common += list(extra)
    obj = os.path.join(workdir, 'a.o')
    elf = os.path.join(workdir, 'a.elf')
    r = subprocess.run(['avr-gcc', '-Os', '-gdwarf-4', '-c',
                        '-fno-eliminate-unused-debug-types'] + common +
                       ['-o', obj, main_c],
                       cwd=src_dir, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError('compile failed:\n' + r.stderr[-2000:])
    # --noinhibit-exec: still write the ELF when the program is too big
    # for flash; only the data layout is needed here
    link = ['avr-gcc', '-Os', '-mrelax', '-Wl,--noinhibit-exec',
            '-mmcu=' + mcu]
    if os.path.isdir(dfp_path):
        link += ['-B', '%s/gcc/dev/%s/' % (dfp_path, mcu)]
    r = subprocess.run(link + ['-o', elf, obj],
                       cwd=repo, capture_output=True, text=True)
    if not os.path.exists(elf):
        raise RuntimeError('link failed:\n' + r.stderr[-2000:])
    overflow = 'overflow' in r.stderr
    r = subprocess.run(['avr-gcc', '-E', '-dM'] + common + [main_c],
                       cwd=src_dir, capture_output=True, text=True)
    macros = {}
    for line in r.stdout.splitlines():
        m = re.match(r'#define (\w+)(?:\s+(.*))?$', line)
        if m:
            macros[m.group(1)] = (m.group(2) or '').strip()
    return elf, macros, overflow


def eval_macro(name, macros, depth=0):
    if name not in macros or depth > 20:
        return None
    expr = macros[name]
    if expr == '':
        return True

    def sub(m):
        tok = m.group(0)
        if re.match(r'^(0x[0-9a-fA-F]+|\d+)[uUlL]*$', tok):
            return re.sub(r'[uUlL]+$', '', tok)
        v = eval_macro(tok, macros, depth + 1)
        if isinstance(v, bool) or v is None:
            raise ValueError(tok)
        return str(v)
    try:
        e = re.sub(r'\b\w+\b', sub, expr)
        if not re.match(r'^[\s\d()+\-*/<>%&|^~x0-9a-fA-F]*$', e):
            return None
        e = e.replace('/', '//')
        return int(eval(e, {'__builtins__': {}}))
    except Exception:
        return None


def die_name(d):
    a = d.attributes.get('DW_AT_name')
    return a.value.decode() if a else None


def resolve(d):
    while d.tag in ('DW_TAG_typedef', 'DW_TAG_const_type',
                    'DW_TAG_volatile_type'):
        d = d.get_DIE_from_attribute('DW_AT_type')
    return d


def type_info(d):
    td = d
    d = resolve(d)
    if d.tag == 'DW_TAG_array_type':
        el = d.get_DIE_from_attribute('DW_AT_type')
        dims = []
        for c in d.iter_children():
            if c.tag == 'DW_TAG_subrange_type':
                ub = c.attributes.get('DW_AT_upper_bound')
                dims.append(ub.value + 1 if ub else 0)
        ename = die_name(el) or die_name(resolve(el))
        esize = resolve(el).attributes['DW_AT_byte_size'].value
        n = 1
        for x in dims:
            n *= x
        signed = resolve(el).attributes.get('DW_AT_encoding')
        return dict(type=ename, size=esize * n, esize=esize, dims=dims,
                    signed=bool(signed and signed.value in (5, 6)))
    enc = d.attributes.get('DW_AT_encoding')
    return dict(type=die_name(td) or die_name(d),
                size=d.attributes['DW_AT_byte_size'].value,
                signed=bool(enc and enc.value in (5, 6)))


def parse_elf(path):
    f = open(path, 'rb')
    elf = ELFFile(f)
    dw = elf.get_dwarf_info()
    members = None
    enums = {}
    channel_struct = None
    for cu in dw.iter_CUs():
        for d in cu.iter_DIEs():
            if d.tag == 'DW_TAG_structure_type':
                nm = die_name(d)
                if nm == 'Config' and members is None:
                    members = []
                    for c in d.iter_children():
                        if c.tag != 'DW_TAG_member':
                            continue
                        ti = type_info(c.get_DIE_from_attribute('DW_AT_type'))
                        ti['name'] = die_name(c)
                        ti['offset'] = c.attributes[
                            'DW_AT_data_member_location'].value
                        members.append(ti)
                elif nm == 'Channel' and channel_struct is None:
                    channel_struct = {}
                    for c in d.iter_children():
                        if c.tag == 'DW_TAG_member':
                            channel_struct[die_name(c)] = (
                                c.attributes['DW_AT_data_member_location'].value,
                                resolve(c.get_DIE_from_attribute('DW_AT_type'))
                                .attributes.get('DW_AT_byte_size').value
                                if resolve(c.get_DIE_from_attribute('DW_AT_type'))
                                .attributes.get('DW_AT_byte_size') else 2)
                    sz = d.attributes.get('DW_AT_byte_size')
                    channel_struct['__size__'] = (0, sz.value if sz else 0)
            elif d.tag == 'DW_TAG_enumeration_type':
                vals = [(die_name(c), c.attributes['DW_AT_const_value'].value)
                        for c in d.iter_children()
                        if c.tag == 'DW_TAG_enumerator']
                if vals:
                    enums.setdefault(vals[0][0], vals)
    if members is None:
        raise RuntimeError('struct Config not found')

    symtab = elf.get_section_by_name('.symtab')
    syms = {s.name: s for s in symtab.iter_symbols()}
    cfg = syms['cfg']
    data = elf.get_section_by_name('.data')
    raw = data.data()
    off = cfg['st_value'] - data['sh_addr']
    cfg_bytes = raw[off:off + cfg['st_size']]

    # channel flags, from the channels[] table in flash
    chan_flags = None
    # older releases have a bool `has_args` instead of `flags` (bit 0 = has args)
    fld = None
    if channel_struct:
        fld = 'flags' if 'flags' in channel_struct else (
            'has_args' if 'has_args' in channel_struct else None)
    if fld and 'channels' in syms:
        s = syms['channels']
        csize = channel_struct['__size__'][1]
        foff, fsize = channel_struct[fld]
        for sec in elf.iter_sections():
            a, n = sec['sh_addr'], sec['sh_size']
            if sec['sh_type'] == 'SHT_PROGBITS' and a <= s['st_value'] < a + n:
                b = sec.data()[s['st_value'] - a:s['st_value'] - a + s['st_size']]
                if csize:
                    chan_flags = [b[i + foff]
                                  for i in range(0, len(b) - csize + 1, csize)]
                break
    wl = 'eeprom_wl' in syms
    f.close()
    return members, cfg_bytes, enums, chan_flags, wl


ENUM_KEYS = {
    'aux_patterns': 'aux_off_e',
    'aux_colors': None,          # first enumerator varies (black/red)
    'channel_modes': 'CM_MAIN',  # varies; matched below
    'strobe_modes': None,
}


def pick_enums(enums):
    out = {}
    for first, vals in enums.items():
        names = [n for n, _ in vals]
        if first == 'aux_off_e':
            out['aux_patterns'] = vals
        elif 'aux_rgb_red_e' in names:
            out['aux_colors'] = vals
        elif any(n.startswith('CM_') for n in names) and first.startswith('CM_'):
            out['channel_modes'] = vals
        elif any(n.endswith('_strobe_e') for n in names) or 'party_strobe_e' in names:
            out['strobe_modes'] = vals
        elif first in ('aux1_off_e', 'aux1_low_e') or 'aux1_blinking_e' in names:
            out['aux1_patterns'] = vals
    return out


def one(repo, model, mcu, name, tdir):
    with tempfile.TemporaryDirectory() as wd:
        elf, macros, overflow = compile_target(repo, model, mcu, tdir, wd)
        members, cfg_bytes, enums, chan_flags, wl = parse_elf(elf)
    feat = sorted(k for k in macros if k.startswith('USE_'))
    nums = {}
    for k in NUMERIC_MACROS:
        v = eval_macro(k, macros)
        if v is not None and not isinstance(v, bool):
            nums[k] = v
    for k in ('TICK_DURING_STANDBY', 'START_AT_MEMORIZED_LEVEL',
              'DUAL_VOLTAGE_FLOOR', 'POLICE_STROBE_USES_AUX'):
        if k in macros:
            feat.append(k)
    enum_out = pick_enums(enums)
    # mid-2023 multi-channel builds (r2023-05-30, r2023-06-29) name their channel modes with
    # #define CM_x n and mark the ones with args in a CHANNEL_HAS_ARGS bitmask, not an enum and
    # a channels[] table
    ncm = nums.get('NUM_CHANNEL_MODES')
    if 'channel_modes' not in enum_out and ncm:
        cms = {}
        for k, v in macros.items():
            if k.startswith('CM_') and re.fullmatch(r'\d+', v) and int(v) < ncm:
                cms.setdefault(int(v), k)
        if len(cms) == ncm:
            enum_out['channel_modes'] = [[cms[i], i] for i in range(ncm)]
    if chan_flags is None and ncm and 'CHANNEL_HAS_ARGS' in macros:
        try:
            bits = int(macros['CHANNEL_HAS_ARGS'].strip('() '), 0)   # e.g. 0b00011000
        except ValueError:
            bits = None
        if bits is not None:
            chan_flags = [(bits >> i) & 1 for i in range(ncm)]
    # police color strobe alternates two channel modes fixed at compile time
    police = None
    if 'USE_POLICE_COLOR_STROBE_MODE' in macros:
        police = [macros.get('POLICE_COLOR_STROBE_CH1', ''), macros.get('POLICE_COLOR_STROBE_CH2', '')]
    return dict(model=model, mcu=mcu, name=name, dir=tdir, police=police,
                layout=[dict(name=m['name'], offset=m['offset'],
                             size=m['size'], type=m['type'],
                             esize=m.get('esize'), dims=m.get('dims'),
                             signed=m.get('signed', False))
                        for m in members],
                defaults=cfg_bytes.hex(),
                enums=enum_out, channel_flags=chan_flags,
                wear_levelled=wl, features=sorted(set(feat)), values=nums,
                size_overflow=overflow)


def main():
    repo, ref, out = sys.argv[1], sys.argv[2], sys.argv[3]
    only = set(sys.argv[4:])
    legacy = is_legacy(repo)
    if legacy:
        # cfg-<name>.h per light; version.h is made by the old build-all.sh
        src = os.path.join(repo, LEGACY_DIR)
        with open(os.path.join(src, 'version.h'), 'w') as f:
            f.write('#define VERSION_NUMBER "%s"\n' % ref[1:11])
        dirs = {}
        rows = []
        for line in open(os.path.join(src, 'MODELS')):
            p = line.split()
            if len(p) >= 3 and re.match(r'^[0-9a-fA-F]{4}$', p[0]) and '(old' not in line:
                rows.append((p[0], p[2], p[1]))   # old MODELS: model, name, mcu
                if os.path.exists(os.path.join(src, 'cfg-%s.h' % p[1])):
                    dirs.setdefault(p[0], 'cfg-%s.h' % p[1])
    else:
        dirs = find_target_dirs(repo)
        rows = read_models(repo)
    jobs = []
    missing = []
    for model, mcu, name in rows:
        if only and name not in only and model not in only:
            continue
        tdir = dirs.get(model)
        if not tdir:
            missing.append(name)
            continue
        jobs.append((model, mcu, name, tdir))
    results, errors = [], {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=os.cpu_count() or 2) as ex:
        futs = {ex.submit(one, repo, *j): j for j in jobs}
        for fu in concurrent.futures.as_completed(futs):
            j = futs[fu]
            try:
                results.append(fu.result())
            except Exception as e:
                errors[j[2]] = str(e)[-600:]
    results.sort(key=lambda r: r['model'])
    json.dump(dict(ref=ref, targets=results, errors=errors,
                   unmatched=missing), open(out, 'w'))
    print('%s: %d targets, %d errors, %d unmatched'
          % (ref, len(results), len(errors), len(missing)))
    for k, v in errors.items():
        print('  ERR', k, v.strip().splitlines()[-1] if v.strip() else '')


if __name__ == '__main__':
    main()
