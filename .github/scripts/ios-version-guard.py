#!/usr/bin/env python3
"""
The version guard of ios-testflight.yml, run before anything is built and
before the App Store Connect key is on the runner.

1. The app target's Debug and Release configurations in project.pbxproj each
   set MARKETING_VERSION once, as a plain version, and to the same value.
2. That version is strictly above the one live on the App Store. Apple closes a
   version once it is released, so a forgotten bump would otherwise be built,
   signed and then refused at the upload.

WHERE THE LIVE VERSION COMES FROM. Apple's public lookup (itunes.apple.com),
which needs no key: a value pinned in the repository would be one more thing
to forget, and forgetting is what this step guards against. Four storefronts
are asked and the highest version counts, so leaving one territory does not
blind the guard. The answer is cached for a day by address, so each run asks
an address of its own. No storefront answering, or none listing the app, FAILS:
a guard that cannot read says so and does not pass.

WHAT IT CANNOT SEE. A version approved but not yet released, and a release so
recent that the lookup does not show it yet. Apple still refuses the upload
then, as it did before this step existed.

Usage (from the repository root):
  python3 .github/scripts/ios-version-guard.py              the guard (network)
  python3 .github/scripts/ios-version-guard.py --self-test  offline: planted
      cases, and rule 1 on the committed project
"""
import http.client
import io
import json
import re
import sys
import time
import urllib.request

PBXPROJ = 'ios/App/App.xcodeproj/project.pbxproj'
BUNDLE_ID = 'com.knowflow.app'
APP_ID = 6820418649
STOREFRONTS = ('sa', 'ae', 'us', 'gb')
ATTEMPTS = 3
PAUSE = 5  # seconds between attempts


class Refused(Exception):
    pass


def parse(version):
    """'1.1.1' as (1, 1, 1); '1.1' as (1, 1, 0), which Apple treats alike."""
    if not re.fullmatch(r'\d+(\.\d+){0,2}', version or ''):
        raise Refused(f'[{version}] is not a version of one to three numbers')
    parts = [int(p) for p in version.split('.')]
    return tuple(parts + [0] * (3 - len(parts)))


def project_version(text):
    """The one MARKETING_VERSION both configurations of the app target agree on."""
    found = {}
    for settings, name in re.findall(r'isa = XCBuildConfiguration;(.*?)\n\t\t\tname = "?(\w+)"?;', text.replace('\r\n', '\n'), re.S):
        if f'PRODUCT_BUNDLE_IDENTIFIER = {BUNDLE_ID};' in settings:
            # A conditional line ("MARKETING_VERSION[sdk=iphoneos*]") counts too:
            # it would win over the plain one in the device archive.
            found[name] = re.findall(r'\bMARKETING_VERSION(?:\[[^\]]*\]"?)? = "?([^";]*)"?;', settings)
    if sorted(found) != ['Debug', 'Release']:
        raise Refused(f'the configurations of {BUNDLE_ID} are {sorted(found)}, not Debug and Release')
    for name, values in found.items():
        if len(values) != 1:
            raise Refused(f'{name} sets MARKETING_VERSION {len(values)} times, not once: {values}')
        parse(values[0])
    debug, release = found['Debug'][0], found['Release'][0]
    if debug != release:
        raise Refused(f'MARKETING_VERSION is {debug} in Debug and {release} in Release; raise both')
    return release


def fetch(storefront, opener=urllib.request.urlopen, pause=PAUSE):
    """One storefront's answer, or None when it cannot be read."""
    url = f'https://itunes.apple.com/lookup?id={APP_ID}&country={storefront}&t={time.time_ns()}'
    for attempt in range(1, ATTEMPTS + 1):
        try:
            with opener(url, timeout=30) as r:
                return json.load(r)
        # URLError, HTTPError and timeouts are OSError; a body cut short is not.
        except (OSError, ValueError, http.client.HTTPException) as e:
            print(f'attempt {attempt} of {ATTEMPTS}: storefront {storefront}: {type(e).__name__}: {e}')
            if attempt < ATTEMPTS:
                time.sleep(pause)
    return None


def live_version(answers):
    """The highest version of this app that any storefront lists."""
    versions = []
    for storefront, answer in answers.items():
        rows = answer.get('results') if isinstance(answer, dict) else None
        if rows is None:
            print(f'storefront {storefront}: not read')
            continue
        mine = [r['version'] for r in rows if r.get('trackId') == APP_ID and r.get('bundleId') == BUNDLE_ID and r.get('version')]
        print(f'storefront {storefront}: {", ".join(mine) or "the app is not listed"}')
        versions += mine
    if not versions:
        raise Refused('no storefront gave the live version; the guard cannot compare, so it does not pass')
    return max(versions, key=parse)


def guard(text, answers):
    version = project_version(text)
    live = live_version(answers)
    if parse(version) <= parse(live):
        raise Refused(f'MARKETING_VERSION {version} is not above {live}, the version live on the App Store; raise it in both configurations of {PBXPROJ} by a pull request')
    return version, live


def self_test():
    def project(debug, release, bundle=BUNDLE_ID):
        out = ''
        for name, lines in (('Debug', debug), ('Release', release)):
            body = ''.join(f'\t\t\t\tMARKETING_VERSION = {v};\n' for v in lines)
            out += f'\t\tX /* {name} */ = {{\n\t\t\tisa = XCBuildConfiguration;\n\t\t\tbuildSettings = {{\n{body}\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = {bundle};\n\t\t\t}};\n\t\t\tname = {name};\n\t\t}};\n'
        return out

    def store(*versions, bundle=BUNDLE_ID, track=APP_ID):
        return {'results': [{'trackId': track, 'bundleId': bundle, 'version': v} for v in versions]}

    same = lambda v: project([v], [v])
    live = {'sa': store('1.1'), 'us': store('1.1')}
    cases = [  # name, project, answers, a word of the refusal (None: it passes)
        ('1.1.1 over a live 1.1', same('1.1.1'), live, None),
        ('1.10 over a live 1.9, by number and not by text', same('1.10'), {'us': store('1.9')}, None),
        ('one storefront down, the other read', same('1.1.1'), {'sa': None, 'us': store('1.1')}, None),
        ('the app left one storefront', same('1.1.1'), {'sa': store('1.1'), 'us': store()}, None),
        ('the bump forgotten', same('1.1'), live, 'not above'),
        ('1.1.0, the same version to Apple', same('1.1.0'), live, 'not above'),
        ('a version below the live one', same('1.0.9'), live, 'not above'),
        ('one storefront already shows 1.1.1', same('1.1.1'), {'sa': store('1.1'), 'us': store('1.1.1')}, 'not above'),
        ('only Release raised', project(['1.1'], ['1.1.1']), live, 'raise both'),
        ('Release has no version', project(['1.1.1'], []), live, '0 times'),
        ('Debug sets it twice', project(['1.1', '1.1.1'], ['1.1.1']), live, '2 times'),
        ('a variable, not a version', same('$(V)'), live, 'not a version'),
        ('no configuration of this app', project(['1.1.1'], ['1.1.1'], bundle='com.other'), live, 'not Debug and Release'),
        ('no storefront read', same('1.1.1'), {'sa': None, 'us': None}, 'cannot compare'),
        ('listed nowhere', same('1.1.1'), {'sa': store(), 'us': store()}, 'cannot compare'),
        ('another app in the answer', same('1.1.1'), {'us': store('0.1', bundle='com.other', track=1)}, 'cannot compare'),
    ]
    bad = 0
    for name, text, answers, word in cases:
        try:
            guard(text, answers)
            said = None
        except Refused as e:
            said = str(e)
        ok = said is None if word is None else bool(said) and word in said
        bad += not ok
        print(f'{"ok  " if ok else "FAIL"} {name}: {"passes" if said is None else "refused, " + said}')
    conditional = same('1.1.1').replace('MARKETING_VERSION = 1.1.1;', 'MARKETING_VERSION = 1.1.1;\n\t\t\t\t"MARKETING_VERSION[sdk=iphoneos*]" = 1.1;')
    try:
        project_version(conditional)
        bad += 1
        print('FAIL a conditional version beside the plain one: passes')
    except Refused as e:
        print(f'ok   a conditional version beside the plain one: refused, {e}')

    def cut_short(times):
        calls = []

        def opener(url, timeout):
            calls.append(url)
            if len(calls) <= times:
                raise http.client.IncompleteRead(b'{')
            return io.BytesIO(json.dumps(live['us']).encode())
        return opener
    for name, times, want in (('cut short once, read again', 1, live['us']), ('cut short every time, not read', ATTEMPTS, None)):
        ok = fetch('us', cut_short(times), 0) == want
        bad += not ok
        print(f'{"ok  " if ok else "FAIL"} an answer {name}')
    with open(PBXPROJ, encoding='utf-8') as f:
        print(f'ok   the committed project: both configurations say {project_version(f.read())}')
    print(f'{len(cases) + 3} planted cases, {bad} wrong')
    return 1 if bad else 0


if __name__ == '__main__':
    try:
        if sys.argv[1:] == ['--self-test']:
            sys.exit(self_test())
        if sys.argv[1:]:
            sys.exit('usage: ios-version-guard.py [--self-test]')
        with open(PBXPROJ, encoding='utf-8') as f:
            project = f.read()
        version, live = guard(project, {s: fetch(s) for s in STOREFRONTS})
        print(f'ok: MARKETING_VERSION {version} in both configurations, above {live} live on the App Store')
    except Refused as e:
        sys.exit(f'FAIL: {e}')
