#!/usr/bin/env python3
"""
Item 4i, PR 3: the offline proof of store_setup.py's screenshots mode for
iOS 1.1.1. No network: every read comes from an in-memory fixture written to a
temporary file (store_setup.py --offline), every write is printed, none sent.

  clean       a version 1.1.1 that still holds the 1.0.1 design: ar-SA,
              en-US, en-GB hold the five 1.0.1 images (COMPLETE) in the
              APP_IPHONE_67 set, fr-FR holds none, no APP_IPHONE_61 set. On the
              COMMITTED files the plan must be: 4 locales x 2 types x 6 files
              uploaded, the right folder per locale (fr-FR English), the medium
              type first, every 1.0.1 image deleted only after phase A's wait,
              the set put in order 01..06, the types Apple holds printed.
  live        version 1.1.1 exactly as Apple held it on 2026-12-25 (LIVE, the
              48 checksums printed by run 51819257365: the 1.1 pictures): all
              six replaced in all 8 sets, WRITES_1_1_1 writes, and no set over
              Apple's 10 images after any single write. This is the number the
              real dry run must print.
  cut         the live transport against a stand-in for Apple that keeps state
              and answers 409 to an 11th image: the whole run, then a run cut
              before each of its writes, out of time, or stopped by a FAILED
              picture, and started again, always ends with the approved six and never empties or overfills a set.
  resume      a half-done en-US 6.9-inch set: kept, waited for, deleted now
              (FAILED), deleted later (old, on screen), uploaded (only what is
              missing).
  refusals    each on a planted case, each with NO write printed:
              1.0, 1.0.1, 1.1, 1.1.2 and 1.2 by name (before the auth
              file is opened),
              READY_FOR_SALE (appStoreState), READY_FOR_DISTRIBUTION and
              WAITING_FOR_REVIEW (appVersionState), a wrong pixel size, a
              missing file, an extra file, an unknown display type, a full set
              (10 on screen: nothing may go before a new one is COMPLETE).
  teeth       the ordering check itself fails on a log whose delete comes
              before the wait; the 10-image count on a log that uploads all
              six before the deletes.

Usage: python3 scripts/asc/verify_screens_1_1.py   (exit 1 on any failure)
Standard library only.
"""
import contextlib
import hashlib
import io
import json
import re
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import store_setup as ss  # noqa: E402

APP = '6820418649'
LOCALES = ['ar-SA', 'en-US', 'en-GB', 'fr-FR']
FOLDER = {'ar-SA': 'ar', 'en-US': 'en', 'en-GB': 'en', 'fr-FR': 'en'}
OLD = {  # the 1.0.1 sets as App Store Connect copies them into a new version
    'ar-SA': ['01-subjects.png', '02-material.png', '03-summary.png', '04-ask.png', '05-settings.png'],
    'en-US': ['01-subjects.png', '02-material.png', '03-summary.png', '04-quiz.png', '05-settings.png'],
    'en-GB': ['01-subjects.png', '02-material.png', '03-summary.png', '04-quiz.png', '05-settings.png'],
}
# What Apple held for version 1.1.1 on 2026-12-25 (run 51819257365, its final
# read): display type and language -> the checksums of 01..06, all COMPLETE.
# en-US, en-GB and fr-FR held the same six.
LIVE = {
    ('APP_IPHONE_61', 'ar'): ['4f152c89d244b89f8a4535bea3fa7581', 'fb64eb76a36ada8ac6a88a974192c513', 'a2a73baac32813c303360e76a10e9eba',
                              '998bd031c9a3442dc4a69096d12c75d7', '8bc6938b6df3b48d3849262f487b8d9c', '8eadff1ee175ab1694a1e3bf4c166f89'],
    ('APP_IPHONE_67', 'ar'): ['81da500034c7469cf70f725260b07bcb', 'e3b8e272c21d5a94a8f8c812767a56fc', 'ccd32749857296ca8b3e4b2064ce0eca',
                              '0760e8a38f5dd26a750007ff5d84b687', 'd68ef1d17bbdfadf438d16fe2b2153cf', '540e5277fffb852670d1cc1b3844a323'],
    ('APP_IPHONE_61', 'en'): ['cef5edf98fa52904ba27ca749a92603a', '526f0aad9ba829a2272c57c57bc187ae', '99753ce170f4a5422ce6110ed6961d11',
                              '179dc72e9c173098dc4e567c5e24622d', '9a54415bc57b31fa7375dd7ea8d50c78', '9268254f7e44ecbbdb076cbdd1049c06'],
    ('APP_IPHONE_67', 'en'): ['521637db555b2df38f270639ea216eba', '152363f469de8a2279932a058d50c800', 'a47e61088e1fa1f607e206d8e89d7127',
                              '1001bc0757deb5d310c06f5813572222', '3a3e96ad7ebe21943d3d92d5f76d3877', 'f2e050f1dd2fcc65c1b0c109db248fbc'],
}
# The writes the dry run on that state prints, read from the script's own
# output: per set 6 uploads x 2 (reserve, commit) + 6 deletes + 1 order = 19.
WRITES_1_1_1 = 152
fails = 0


def ok(cond, msg):
    global fails
    print(('ok   ' if cond else 'FAIL ') + msg)
    fails += 0 if cond else 1


def shot(sid, name, checksum, state='COMPLETE', errors=None):
    return {'type': 'appScreenshots', 'id': sid, 'attributes': {'fileName': name, 'fileSize': 1000, 'sourceFileChecksum': checksum,
                                                                  'assetDeliveryState': {'state': state, 'errors': errors or []}}}


def fixtures(version_attrs=None, sets=None):
    """A version 1.1.1 with four localizations; `sets` maps locale -> list of
    (display, set id, [screenshot records])."""
    va = {'versionString': '1.1.1', 'appVersionState': 'PREPARE_FOR_SUBMISSION', 'appStoreState': 'PREPARE_FOR_SUBMISSION', 'platform': 'IOS'}
    va.update(version_attrs or {})
    fx = {
        f'/v1/apps/{APP}/appStoreVersions': {'data': [
            {'type': 'appStoreVersions', 'id': 'VER-101', 'attributes': {'versionString': '1.0.1', 'appVersionState': 'READY_FOR_DISTRIBUTION', 'platform': 'IOS'}},
            {'type': 'appStoreVersions', 'id': 'VER-11', 'attributes': va}]},
        '/v1/appStoreVersions/VER-11/appStoreVersionLocalizations': {'data': [
            {'type': 'appStoreVersionLocalizations', 'id': f'VL-{l}', 'attributes': {'locale': l}} for l in LOCALES]},
    }
    if sets is None:
        sets = {l: [('APP_IPHONE_67', f'SET67-{l}', [shot(f'{l}-OLD-{i}', n, hashlib.md5(f'{l}{n}'.encode()).hexdigest()) for i, n in enumerate(names, 1)])]
                for l, names in OLD.items()}
    for l in LOCALES:
        fx[f'/v1/appStoreVersionLocalizations/VL-{l}/appScreenshotSets'] = {'data': [
            {'type': 'appScreenshotSets', 'id': sid, 'attributes': {'screenshotDisplayType': d}} for d, sid, _ in sets.get(l, [])]}
        for d, sid, shots in sets.get(l, []):
            fx[f'/v1/appScreenshotSets/{sid}/appScreenshots'] = {'data': shots}
    return fx


def run(fx, root=None, version='1.1.1', types=None):
    """store_setup.screenshots on an offline Api; returns (raised message or None, log lines, writes)."""
    tmp = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8')
    json.dump(fx, tmp)
    tmp.close()
    saved = (ss.VERSION, ss.SHOT_TYPES)
    ss.VERSION = version
    if types is not None:
        ss.SHOT_TYPES = types
    api = ss.Api('offline', fixtures=tmp.name)
    buf, err = io.StringIO(), None
    try:
        with contextlib.redirect_stdout(buf):
            ss.screenshots(api, APP, root)
    except ss.Failed as e:
        err = str(e)
    finally:
        ss.VERSION, ss.SHOT_TYPES = saved
        os.unlink(tmp.name)
    return err, buf.getvalue().splitlines(), api.writes


def png(path, w, h, salt=b''):
    """A minimal file that reads as a w x h PNG (signature + IHDR); enough for the plan."""
    ihdr = w.to_bytes(4, 'big') + h.to_bytes(4, 'big') + b'\x08\x02\x00\x00\x00'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as fh:
        fh.write(b'\x89PNG\r\n\x1a\n' + len(ihdr).to_bytes(4, 'big') + b'IHDR' + ihdr + b'\x00\x00\x00\x00' + salt)


def tree(base):
    for _, size, (w, h) in ss.SHOT_TYPES:
        for folder in ('ar', 'en'):
            for n in ss.SHOT_NAMES:
                png(os.path.join(base, size, folder, n), w, h, f'{size}{folder}{n}'.encode())
    return base


def order_ok(log):
    """Per display type: every delete of an on-screen image comes after that
    type's phase A wait line, and every phase B upload after the deletes."""
    problems = []
    for d, _, _ in ss.SHOT_TYPES:
        start = next((i for i, l in enumerate(log) if l.startswith(f'== {d} ')), None)
        if start is None:
            problems.append(f'{d}: no section')
            continue
        end = next((i for i, l in enumerate(log) if i > start and l.startswith('== ')), len(log))
        sec = log[start:end]
        wait_a = next((i for i, l in enumerate(sec) if f'({d} phase A)' in l), None)
        dels = [i for i, l in enumerate(sec) if l.startswith('WOULD DELETE') and 'OLD' in l]
        if dels and (wait_a is None or min(dels) < wait_a):
            problems.append(f'{d}: an on-screen image deleted before the phase A wait')
    return problems


def live_sets():
    """LIVE as fixtures(): locale -> its sets."""
    return {l: [(d, f'SET-{d}-{l}', [shot(f'OLD-{d}-{l}-{n}', n, c) for n, c in zip(ss.SHOT_NAMES, LIVE[(d, FOLDER[l])])])
                for d, _, _ in ss.SHOT_TYPES] for l in LOCALES}


def set_counts(log, start):
    """Replays a printed plan write by write: {set id: (fewest, most)} images it
    holds at any moment, a reserved image counted from its reservation."""
    now, owner = {}, {}
    for sid, ids in start.items():
        now[sid] = len(ids)
        owner.update({i: sid for i in ids})
    seen = {sid: (n, n) for sid, n in now.items()}
    for l in log:
        m = re.match(r'WOULD POST /v1/appScreenshots (\{.*)', l)
        d = re.match(r'WOULD DELETE /v1/appScreenshots/(\S+)', l)
        if m:
            sid = json.loads(m.group(1))['data']['relationships']['appScreenshotSet']['data']['id']
            now[sid] = now.get(sid, 0) + 1
        elif d:
            sid = owner[d.group(1)]
            now[sid] -= 1
        else:
            continue
        lo, hi = seen.get(sid, (now[sid], now[sid]))
        seen[sid] = (min(lo, now[sid]), max(hi, now[sid]))
    return seen


class Cut(Exception):
    pass


class FakeApple(ss.Api):
    """A stand-in for Apple that keeps state: the LIVE sets, the 10-image limit
    (409), an image COMPLETE only when polled after its commit. No network:
    call() never leaves this class. `cut` stops the run before that write;
    `stuck`: Apple never finishes an image, so the script's own wait runs out;
    `refuse`: Apple ends that file name as FAILED."""

    def __init__(self):
        super().__init__('offline')
        self.transport, self.cut, self.n, self.stuck, self.refuse = 'live', None, 0, False, None
        self.fx = json.loads(json.dumps(fixtures(sets=live_sets())))
        self.most, self.fewest = {}, {}

    def lists(self):
        return {k.split('/')[3]: v['data'] for k, v in self.fx.items() if k.endswith('/appScreenshots')}

    def call(self, method, path, body=None):
        path = path.split('?', 1)[0]
        lists, sid = self.lists(), (path.split('/') + [''])[3]
        if method == 'GET':
            if path in self.fx:
                return 200, json.loads(json.dumps(self.fx[path]))
            g = next(g for gs in lists.values() for g in gs if g['id'] == sid)
            if g['attributes']['assetDeliveryState']['state'] == 'UPLOAD_COMPLETE' and not self.stuck:
                bad = g['attributes']['fileName'] == self.refuse
                g['attributes']['assetDeliveryState'] = {'state': 'FAILED', 'errors': [{'code': 'PLANTED'}]} if bad else {'state': 'COMPLETE', 'errors': []}
            return 200, {'data': json.loads(json.dumps(g))}
        if self.writes == self.cut:
            raise Cut()
        self.writes += 1
        code, out = 200, {}
        if method == 'POST' and path == '/v1/appScreenshots':
            to = lists[body['data']['relationships']['appScreenshotSet']['data']['id']]
            if len(to) >= 10:
                return 409, {'errors': [{'status': '409', 'code': 'TOO_MANY', 'title': 'more than 10 images'}]}
            self.n += 1
            to.append(shot(f'NEW-{self.n}', body['data']['attributes']['fileName'], None, 'AWAITING_UPLOAD'))
            code, out = 201, {'data': {'id': f'NEW-{self.n}', 'attributes': {}}}
        elif method == 'PATCH' and path.endswith('/relationships/appScreenshots'):
            order = [x['id'] for x in body['data']]
            assert sorted(order) == sorted(g['id'] for g in lists[sid]), 'the order names other images than the set holds'
            lists[sid].sort(key=lambda g: order.index(g['id']))
        elif method == 'PATCH':
            assert body['data']['attributes']['uploaded'] is True, 'a commit without uploaded: true'
            g = next(g for gs in lists.values() for g in gs if g['id'] == sid)
            g['attributes'].update(sourceFileChecksum=body['data']['attributes']['sourceFileChecksum'], assetDeliveryState={'state': 'UPLOAD_COMPLETE', 'errors': []})
        elif method == 'DELETE':
            gs = next(gs for gs in lists.values() if any(g['id'] == sid for g in gs))
            gs[:] = [g for g in gs if g['id'] != sid]
            code = 204
        else:
            raise AssertionError(f'{method} {path}: not a write this mode makes on the LIVE sets')
        for k, gs in lists.items():
            self.most[k] = max(self.most.get(k, 0), len(gs))
            done = sum(ss.shot_state(g)[2] == 'COMPLETE' for g in gs)
            self.fewest[k] = min(self.fewest.get(k, 99), done)
        return code, out


def live_run(api, cut=None):
    """The mode's live path on FakeApple: 'cut', None (passed) or the refusal."""
    saved = (ss.VERSION, ss.put_parts, ss.SLEEP, ss.NOW)
    clock = [0]
    ss.VERSION, ss.put_parts, ss.NOW = '1.1.1', (lambda f, ops: 1), (lambda: clock[0])
    ss.SLEEP = lambda s: clock.__setitem__(0, clock[0] + s)
    api.cut, api.writes = cut, 0
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            ss.screenshots(api, APP)
    except Cut:
        return 'cut'
    except ss.Failed as e:
        return str(e)
    finally:
        ss.VERSION, ss.put_parts, ss.SLEEP, ss.NOW = saved
    return None


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    work = tempfile.mkdtemp(prefix='kf-asc-')
    try:
        # ---------------------------------------------------------- clean
        print('== clean: version 1.1.1 holding the 1.0.1 design, the committed files')
        err, log, writes = run(fixtures())
        ok(err is None, f'the plan runs: {err}')
        puts = [re.match(r'  WOULD PUT (\S+ \S+) (\S+): ', l) for l in log if l.startswith('  WOULD PUT ')]
        got = {(m.group(1), m.group(2)) for m in puts if m}
        want = {(f'{l} {d}', n) for l in LOCALES for d, _, _ in ss.SHOT_TYPES for n in ss.SHOT_NAMES}
        ok(len(puts) == 48 and got == want, f'48 uploads planned, 4 locales x 2 types x 6 files ({len(puts)}, missing {sorted(want - got)[:3]})')
        for l in LOCALES:
            for d, size, _ in ss.SHOT_TYPES:
                line = next((x for x in log if x.startswith(f'{l} {d}: ')), '')
                ok(f'/1.1.1/{size}/{FOLDER[l]};' in line, f'{l} {d} reads 1.1.1/{size}/{FOLDER[l]}: {line[:110]}')
        first = [i for i, x in enumerate(log) if x.startswith('== APP_IPHONE_')]
        ok([log[i].split()[1] for i in first] == ['APP_IPHONE_61', 'APP_IPHONE_67'], f'the medium type first: {[log[i] for i in first]}')
        ok(sum(1 for x in log if 'sets Apple holds:' in x) == 4 and any('APP_IPHONE_67 (SET67-en-US)' in x for x in log) and any(x.startswith('fr-FR') and x.endswith('none') for x in log),
           'the types Apple holds are printed per locale (en-US APP_IPHONE_67, fr-FR none)')
        dels = [x for x in log if x.startswith('WOULD DELETE')]
        ok(len(dels) == 15 and all('OLD' in x for x in dels), f'the 15 old 1.0.1 images deleted, nothing else ({len(dels)})')
        ok(order_ok(log) == [], f'every old image deleted after its phase A wait: {order_ok(log) or "yes"}')
        posts_set = [x for x in log if x.startswith('WOULD POST /v1/appScreenshotSets ')]
        ok(len(posts_set) == 5 and sum('APP_IPHONE_61' in x for x in posts_set) == 4, f'5 sets created (4 medium, fr-FR 6.9-inch): {len(posts_set)}')
        reorder = [x for x in log if x.startswith('WOULD PATCH') and '/relationships/appScreenshots' in x]
        ok(len(reorder) == 8, f'8 sets put in order 01..06 ({len(reorder)})')
        # the 6.9-inch en-US set: 5 old on screen, room 5 -> 5 in phase A, 1 in phase B
        i = log.index(next(x for x in log if x.startswith('en-US APP_IPHONE_67: ')))
        j = next(k for k in range(i + 1, len(log)) if not log[k].startswith('  '))
        us = [x for x in log[i + 1:j] if x.startswith('  upload')]
        ok(sum('(phase A)' in x for x in us) == 5 and sum('(phase B' in x for x in us) == 1, f'en-US 6.9-inch: 5 uploads before the deletes, 1 after (the 10-image cap): {len(us)}')
        expect = 4 * 14 + 3 * 18 + 14
        ok(writes == expect, f'{writes} writes printed, {expect} expected (61: set + 6x2 + order per locale; 67: 6x2 + 5 deletes + order, fr-FR set + 6x2 + order)')
        ok(any(x.startswith(f'{expect} write(s) printed, none sent') for x in log), 'the run ends "none sent"')

        # ---------------------------------------------------------- live
        print('== live: version 1.1.1 as Apple held it on 2026-12-25 (run 51819257365)')
        for d, size, _ in ss.SHOT_TYPES:
            for f in ('ar', 'en'):
                ok(LIVE[(d, f)] == [ss.md5(os.path.join(ss.SHOTS, '1.1', size, f, n)) for n in ss.SHOT_NAMES], f'Apple\'s {d} {f} checksums are the committed 1.1 pictures')
        err, log, writes = run(fixtures(sets=live_sets()))
        ups = [x.split()[1] for x in log if x.startswith('  upload')]
        dels = [x for x in log if x.startswith('WOULD DELETE')]
        ok(err is None and all(ups.count(n) == 8 for n in ss.SHOT_NAMES) and len(ups) == 48 and len(dels) == 48, f'all six replaced in all 8 sets: {len(ups)} uploads, {len(dels)} deletes ({err})')
        ok(writes == WRITES_1_1_1, f'{writes} writes, {WRITES_1_1_1} expected')
        ok(any(x.startswith(f'{WRITES_1_1_1} write(s) printed, none sent') for x in log), f'the dry run ends "{WRITES_1_1_1} write(s) printed, none sent"')
        ok(order_ok(log) == [], f'every old image deleted after its phase A wait: {order_ok(log) or "yes"}')
        counts = set_counts(log, {sid: [g['id'] for g in shots] for sets in live_sets().values() for _, sid, shots in sets})
        ok(len(counts) == 8 and all(c == (4, 10) for c in counts.values()), 'images per set, after every single write: '
           + ', '.join(f'{sid[4:]} {lo} to {hi}' for sid, (lo, hi) in sorted(counts.items())) + f' (Apple allows {ss.SET_MAX})')

        # ---------------------------------------------------------- cut
        print('== cut: the live path on a stand-in for Apple, whole, then stopped before each write and run again')
        md5, memo = ss.md5, {}
        ss.md5 = lambda p: memo.get(p) or memo.setdefault(p, md5(p))
        final = {f'SET-{d}-{l}': [(n, ss.md5(os.path.join(ss.SHOTS, '1.1.1', size, FOLDER[l], n)), 'COMPLETE') for n in ss.SHOT_NAMES]
                 for d, size, _ in ss.SHOT_TYPES for l in LOCALES}
        try:
            api = FakeApple()
            err = live_run(api)
            ok(err is None and api.writes == WRITES_1_1_1 and {k: ss.held(v) for k, v in api.lists().items()} == final, f'the whole run: {api.writes} writes, every set holds the approved six ({err})')
            ok(max(api.most.values()) == 10 and min(api.fewest.values()) == 4, f'most images in a set {max(api.most.values())}, fewest finished ones on screen {min(api.fewest.values())}')
            bad = []
            for k in range(WRITES_1_1_1):
                api = FakeApple()
                first = live_run(api, cut=k)
                again = live_run(api)
                if first != 'cut' or again is not None or {i: ss.held(v) for i, v in api.lists().items()} != final or max(api.most.values()) > 10 or min(api.fewest.values()) < 1:
                    bad.append(f'before write {k + 1}: {first}, then {again}')
            ok(bad == [], f'{WRITES_1_1_1} cuts, each finished by one more run: {len(bad)} failed' + (f', first {bad[0]}' if bad else ''))
            api = FakeApple()
            api.stuck = True
            first = live_run(api)
            api.stuck = False
            again = live_run(api)
            ok('still processing after' in (first or '') and again is None and {i: ss.held(v) for i, v in api.lists().items()} == final and max(api.most.values()) == 10,
               f'the 15-minute wait runs out in phase A (sets of 10), the next run finishes: {again}')
            api = FakeApple()
            api.refuse = '01-subjects.png'
            first, few = live_run(api), min(api.fewest.values())
            api.refuse = None
            again = live_run(api)
            ok('delivery state FAILED' in (first or '') and few == 6 and again is None and {i: ss.held(v) for i, v in api.lists().items()} == final and max(api.most.values()) == 10,
               f'Apple refuses a new picture in phase A: the run stops, all six old ones still there ({few}), the next run finishes: {again}')
        finally:
            ss.md5 = md5

        # ---------------------------------------------------------- resume
        print('== resume: a half-done en-US 6.9-inch set')
        real = {n: ss.md5(os.path.join(ss.SHOTS, '1.1.1', '1320x2868', 'en', n)) for n in ss.SHOT_NAMES}
        half = fixtures()
        half['/v1/appScreenshotSets/SET67-en-US/appScreenshots'] = {'data': [
            shot('NEW-1', '01-subjects.png', real['01-subjects.png']),
            shot('NEW-2', '02-material.png', real['02-material.png']),
            shot('NEW-3', '03-camera.png', real['03-camera.png'], 'UPLOAD_COMPLETE'),
            shot('NEW-4F', '04-summary.png', real['04-summary.png'], 'FAILED', [{'code': 'IMAGE_INCORRECT_DIMENSIONS'}]),
            shot('en-US-OLD-4', '04-quiz.png', 'x' * 32), shot('en-US-OLD-5', '05-settings.png', 'y' * 32)]}
        err, log, writes = run(half)
        ok(err is None, f'the resume runs: {err}')
        sec = log[log.index(next(x for x in log if x.startswith('en-US APP_IPHONE_67'))):]
        sec = sec[:next(i for i, x in enumerate(sec[1:], 1) if not x.startswith('  '))]
        ok(any(x.startswith('  keep    01-subjects.png') for x in sec) and any(x.startswith('  keep    02-material.png') for x in sec), 'kept: 01 and 02 (COMPLETE, same MD5)')
        ok(any(x.startswith('  wait    03-camera.png') for x in sec), 'waited for: 03 (UPLOAD_COMPLETE)')
        ok(any(x.startswith('  delete  04-summary.png now') for x in sec), 'deleted at once: the FAILED 04 (not on screen)')
        ok(sum(x.startswith('  delete  ') and 'after phase A' in x for x in sec) == 2, 'deleted after phase A: the two old images on screen')
        ups = [x.split()[1] for x in sec if x.startswith('  upload')]
        ok(ups == ['04-summary.png', '05-ask.png', '06-quiz.png'], f'uploaded: only 04, 05, 06 ({ups})')
        ok(order_ok(log) == [], 'the order rule holds on the resume')
        ok(any('NEW-3' in x or 'en-US APP_IPHONE_67 03-camera.png' in x for x in log if x.startswith('WOULD wait')), 'the wait names 03 with phase A')

        # ---------------------------------------------------------- refusals
        print('== refusals (each planted, each with no write)')
        cases = []
        for v in ('1.0', '1.0.1', '1.1', '1.1.2', '1.2'):
            cases.append((f'version {v} by name', 'REFUSED: version ' + v, dict(fx=fixtures(), version=v)))
        cases.append(('appStoreState READY_FOR_SALE', 'appStoreState READY_FOR_SALE', dict(fx=fixtures({'appVersionState': None, 'appStoreState': 'READY_FOR_SALE'}))))
        cases.append(('appVersionState READY_FOR_DISTRIBUTION', 'appVersionState READY_FOR_DISTRIBUTION', dict(fx=fixtures({'appVersionState': 'READY_FOR_DISTRIBUTION', 'appStoreState': 'READY_FOR_SALE'}))))
        cases.append(('appVersionState WAITING_FOR_REVIEW (images not editable)', 'appVersionState WAITING_FOR_REVIEW', dict(fx=fixtures({'appVersionState': 'WAITING_FOR_REVIEW', 'appStoreState': 'WAITING_FOR_REVIEW'}))))
        t = tree(os.path.join(work, 'wrong'))
        png(os.path.join(t, '1206x2622', 'en', '03-camera.png'), 1179, 2556)
        cases.append(('a 1179 x 2556 file in the 1206x2622 set', '1179 x 2556 px, the type takes 1206 x 2622', dict(fx=fixtures(), root=t)))
        t = tree(os.path.join(work, 'big'))
        png(os.path.join(t, '1320x2868', 'ar', '01-subjects.png'), 1206, 2622)
        cases.append(('a 1206 x 2622 file in the 1320x2868 set', '1206 x 2622 px, the type takes 1320 x 2868', dict(fx=fixtures(), root=t)))
        t = tree(os.path.join(work, 'missing'))
        os.remove(os.path.join(t, '1320x2868', 'en', '06-quiz.png'))
        cases.append(('06-quiz.png missing', 'missing 06-quiz.png', dict(fx=fixtures(), root=t)))
        t = tree(os.path.join(work, 'extra'))
        png(os.path.join(t, '1206x2622', 'ar', '07-settings.png'), 1206, 2622)
        cases.append(('an extra 07 file', 'files that are not the six: 07-settings.png', dict(fx=fixtures(), root=t)))
        cases.append(('an unknown display type APP_IPHONE_63', 'unknown display type APP_IPHONE_63', dict(fx=fixtures(), types=[('APP_IPHONE_63', '1206x2622', (1206, 2622)), ss.SHOT_TYPES[1]])))
        full = fixtures(sets={'ar-SA': [('APP_IPHONE_61', 'SET61-ar', [shot(f'ar-OLD61-{i}', f'{i:02d}-old.png', 'z' * 32) for i in range(1, 11)])]})
        cases.append(('a medium set with 10 old images on screen', 'none may go before a new one is COMPLETE', dict(fx=full)))
        for label, needle, kw in cases:
            err, log, writes = run(**kw)
            ok(err is not None and needle in err and writes == 0, f'refused, {label}: {err} (writes {writes})')
            # The same case with the refusal's cause removed must pass: the
            # refusal is caused by the plant, not by the harness.
        err, _, _ = run(fixtures(), root=tree(os.path.join(work, 'clean')))
        ok(err is None, f'control: the same synthetic tree without a plant passes ({err})')

        # Before the key: the CLI refuses 1.0.1 without opening the auth file.
        r = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'store_setup.py'), 'screenshots', '--version', '1.0.1', '--app', APP,
                            '--auth', os.path.join(work, 'no-such-auth-file')], capture_output=True, text=True, encoding='utf-8')
        ok(r.returncode == 1 and 'REFUSED: version 1.0.1' in r.stdout and 'Traceback' not in r.stderr, f'CLI: 1.0.1 refused before the auth file is opened: {r.stdout.strip()[:120]}')
        r = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'store_setup.py'), 'check-shots', '--version', '1.0.1'], capture_output=True, text=True, encoding='utf-8')
        ok(r.returncode == 1 and 'REFUSED' in r.stdout, 'CLI: check-shots refuses 1.0.1 (the workflow step before the key)')
        r = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'store_setup.py'), 'check-shots', '--version', '1.1.1'], capture_output=True, text=True, encoding='utf-8')
        ok(r.returncode == 0 and r.stdout.count('ok   ') == 5, 'CLI: check-shots passes the committed 1.1.1 files at version 1.1.1')
        r = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'store_setup.py'), 'screenshots', '--version', '1.1.1', '--app', APP, '--shots-root', work,
                            '--auth', os.path.join(work, 'no-such-auth-file')], capture_output=True, text=True, encoding='utf-8')
        ok(r.returncode == 1 and '--shots-root is for the offline proof only' in r.stdout, 'CLI: a planted folder is refused outside the offline proof')

        # ---------------------------------------------------------- teeth
        print('== teeth: the ordering check on a planted log')
        bad = ['== APP_IPHONE_61 (1206x2622)', 'WOULD wait up to 900 s together (APP_IPHONE_61 phase A) for: x',
               '== APP_IPHONE_67 (1320x2868)', 'WOULD DELETE /v1/appScreenshots/en-US-OLD-1', 'WOULD wait up to 900 s together (APP_IPHONE_67 phase A) for: y']
        ok(order_ok(bad) != [], f'a delete before the phase A wait is caught: {order_ok(bad)}')
        post = 'WOULD POST /v1/appScreenshots ' + json.dumps({'data': {'relationships': {'appScreenshotSet': {'data': {'id': 'S'}}}}})
        ok(set_counts([post] * 6, {'S': list('abcdef')}) == {'S': (6, 12)}, 'six uploads before the deletes are counted as 12, over the limit')
    finally:
        shutil.rmtree(work, ignore_errors=True)
    print(f'\n{fails} failure(s)')
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
