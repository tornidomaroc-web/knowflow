#!/usr/bin/env python3
"""
The store listing in docs/store fits Apple's limits and keeps the EULA line.
Offline: no network, no key. typecheck.yml runs it, and counts a change to a
docs/store/ASC_ANSWERS*.md file as code so that it is never skipped.

WHAT IS READ. The same blocks the asc-store-setup modes send, through the same
parser (store_setup.marked), plus the texts the owner pastes by hand: the
Arabic name, promotional text and description, and the review notes.

LIMITS, as Apple counts them:
  name 30, subtitle 30, promotional text 170, description 4,000 characters;
  keywords 100 CHARACTERS, each longer than two. App Store Connect Help says
    "100 bytes"; developer.apple.com/app-store/product-page and /search say
    "100 characters". App Store Connect itself took 100 Arabic characters
    (182 bytes) for ar-SA: asc-store-setup run 40778636326, read back equal.
  review notes 4,000 BYTES (App Store Connect Help). No run contradicts it.
A character is counted the stricter of two ways, code points or UTF-16 units.

THE EULA LINE. "your app and App Store metadata must include links to your
Terms of Use" (developer.apple.com/app-store/subscriptions). The four live
descriptions end with EULA; a file here without it would delete it from the
store on the next run (ar-SA: the next paste, no mode writes that field).

Every rule is then broken on a temporary copy of the files, one at a time, and
the check must fail on that copy, naming that field and nothing else.
"""
import os
import re
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import store_setup as ss  # noqa: E402

STORE = os.path.join(ss.ROOT, 'docs', 'store')
EULA = 'Terms of Use (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/'
LIMITS = {'name': 30, 'subtitle': 30, 'keywords': 100, 'promotionalText': 170, 'description': 4000}
NOTES_BYTES = 4000
# locale -> [(file, marker tag, fields)]
BLOCKS = {
    'ar-SA': [('ASC_ANSWERS_AR.md', 'asc-ar', ('name', 'subtitle', 'keywords')), ('ASC_ANSWERS.md', 'asc-ar', ('promotionalText', 'description'))],
    'en-US': [('ASC_ANSWERS_EN.md', 'asc-en', tuple(LIMITS))],
    'en-GB': [('ASC_ANSWERS_GB.md', 'asc-en-gb', tuple(LIMITS))],
    'fr-FR': [('ASC_ANSWERS_FR.md', 'asc-fr', tuple(LIMITS))],
}
NOTES = ('ASC_ANSWERS.md', re.compile(r'<!-- asc-review-notes:begin -->\n```\n(.*?)\n```\n<!-- asc-review-notes:end -->', re.S))


def read(path):
    return open(path, encoding='utf-8', newline='').read().replace('\r\n', '\n')


def length(text):
    return max(len(text), len(text.encode('utf-16-le')) // 2)


def check(store):
    """(lines, failures): one line per field; a failure is (label, reason)."""
    lines, bad = [], []
    for locale, blocks in BLOCKS.items():
        for name, tag, fields in blocks:
            for key in fields:
                label = f'{locale} {key}'
                try:
                    text = ss.marked(os.path.join(store, name), tag, (key,))[key]
                except (ss.Failed, ValueError):  # ValueError: relpath across Windows drives
                    bad.append((label, f'its markers are not in {name}'))
                    continue
                n, limit = length(text), LIMITS[key]
                lines.append(f'{label}: {n} of {limit} characters')
                if not text.strip():
                    bad.append((label, 'empty'))
                if n > limit:
                    bad.append((label, f'{n} characters, {n - limit} over Apple\'s {limit}'))
                if key == 'keywords':
                    short = [w for w in text.split(',') if len(w.strip()) < 3]
                    if short:
                        bad.append((label, f'keywords of two characters or fewer: {short}'))
                if key == 'description' and (text.split('\n')[-1] != EULA or text.count(EULA) != 1):
                    bad.append((label, 'its last line is not the EULA line, exactly once'))
    m = NOTES[1].search(read(os.path.join(store, NOTES[0])))
    if not m:
        bad.append(('review notes', 'their markers are not in ' + NOTES[0]))
    else:
        n = len(m.group(1).encode('utf-8'))
        if not m.group(1).strip():
            bad.append(('review notes', 'empty'))
        lines.append(f'review notes: {n} of {NOTES_BYTES} bytes')
        if n > NOTES_BYTES:
            bad.append(('review notes', f'{n} bytes, {n - NOTES_BYTES} over Apple\'s {NOTES_BYTES}'))
    return lines, bad


def plants():
    """(what is broken, the label that must fail or None, file, edit) for every rule on every field."""
    def block(tag, key, change):
        rx = re.compile(r'(<!-- ' + tag + ':' + key + r':begin -->\n```\n)(.*?)(\n```\n)', re.S)
        return lambda t: rx.sub(lambda m: m[1] + change(m[2]) + m[3], t, count=1)

    def pad(limit, key):
        # Up to exactly `limit`: a word for the keywords, a first line for the description.
        def change(text):
            if key == 'description':
                return 'x' * (limit - length(text) - 1) + '\n' + text
            return text + 'x' * (limit - length(text))
        return change

    out = []
    for locale, blocks in BLOCKS.items():
        for name, tag, fields in blocks:
            for key in fields:
                label, limit = f'{locale} {key}', LIMITS[key]
                out.append((f'{label} at {limit}', None, name, block(tag, key, pad(limit, key))))
                out.append((f'{label} at {limit + 1}', label, name, block(tag, key, pad(limit + 1, key))))
                if key == 'keywords':
                    out.append((f'{label} with a two-letter keyword', label, name, block(tag, key, lambda t: 'ab,' + t.split(',', 1)[1])))
                if key == 'description':
                    out.append((f'{label} without the EULA line', label, name, block(tag, key, lambda t: t.replace('\n' + EULA, ''))))
                    out.append((f'{label} with another EULA address', label, name, block(tag, key, lambda t: t.replace('stdeula/', 'eula/'))))
    out.append(('en-US subtitle without its marker', 'en-US subtitle', 'ASC_ANSWERS_EN.md', lambda t: t.replace('<!-- asc-en:subtitle:begin -->', '')))
    # 4,001 bytes in fewer than 4,000 characters: only a count in bytes sees it.
    out.append(('review notes empty', 'review notes', NOTES[0], lambda t: NOTES[1].sub(lambda m: m[0].replace(m[1], ' '), t, count=1)))
    grow = lambda size: lambda t: NOTES[1].sub(lambda m: m[0].replace(m[1], fill(m[1], size)), t, count=1)
    out.append((f'review notes at {NOTES_BYTES} bytes', None, NOTES[0], grow(NOTES_BYTES)))
    out.append((f'review notes at {NOTES_BYTES + 1} bytes, fewer characters', 'review notes', NOTES[0], grow(NOTES_BYTES + 1)))
    return out


def fill(text, size):
    room = size - len(text.encode('utf-8'))
    return text + '\u0639' * (room // 2) + 'x' * (room % 2)


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    lines, bad = check(STORE)
    print('\n'.join('  ' + l for l in lines))
    for label, why in bad:
        print(f'FAIL {label}: {why}')
    if bad:
        return 1
    print(f'ok   {len(lines)} fields fit, and the four descriptions end with the EULA line')
    wrong = 0
    todo = plants()
    with tempfile.TemporaryDirectory() as tmp:
        names = sorted({n for blocks in BLOCKS.values() for n, _, _ in blocks})
        for what, label, name, edit in todo:
            for n in names:
                shutil.copyfile(os.path.join(STORE, n), os.path.join(tmp, n))
            before = read(os.path.join(tmp, name))
            after = edit(before)
            open(os.path.join(tmp, name), 'w', encoding='utf-8', newline='').write(after)
            got = check(tmp)[1]
            fine = {g[0] for g in got} == ({label} if label else set())
            # A plant that changed nothing proves nothing.
            if label and after == before:
                fine = False
            wrong += 0 if fine else 1
            print(('ok   ' if fine else 'FAIL ') + f'planted: {what} -> ' + ('; '.join(f'{a}: {b}' for a, b in got) or 'passes'))
    print(f'{len(todo)} plants, {wrong} wrong')
    return 1 if wrong else 0


if __name__ == '__main__':
    sys.exit(main())
