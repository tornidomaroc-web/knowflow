#!/usr/bin/env python3
"""
No write mode of store_setup.py touches a version that is not editable, and
none runs without a version named. Offline: no network, no key, no real Api.

  guard     english, arabic, en-gb, fr-fr and settings, called on a fake Api
            that records every call and answers from memory. For a version that
            is missing, or whose appVersionState or appStoreState is outside
            EDITABLE, the mode must refuse for that reason with not one call
            other than GET recorded. The listing modes also without an App
            Info that is not live. (verify_screens_1_1.py holds the
            screenshots mode to the same.)
  control   the same fake with an editable version: the mode goes through and
            does write, so a refusal above comes from its planted state.
  version   the command line without --version, with an auth file that does not
            exist: refused by name before that file is opened. And the
            workflow's version input is required and has no default.

Usage: python3 scripts/asc/verify_version_guard.py   (exit 1 on any failure)
Standard library only.
"""
import contextlib
import io
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import store_setup as ss  # noqa: E402

APP = '1234567890'
VERSION = '9.9.9'
LISTING = ('english', *ss.LOCALE_MODES)
WRITERS = (*LISTING, 'settings')
OPEN = 'PREPARE_FOR_SUBMISSION'
CLOSED = ('READY_FOR_DISTRIBUTION', 'WAITING_FOR_REVIEW', 'IN_REVIEW', 'PENDING_DEVELOPER_RELEASE', 'ACCEPTED')
WORKFLOW = os.path.join(ss.ROOT, '.github', 'workflows', 'asc-store-setup.yml')
fails = 0


def ok(cond, msg):
    global fails
    print(('ok   ' if cond else 'FAIL ') + msg)
    fails += 0 if cond else 1


def answers(states=(OPEN, OPEN), named=VERSION, info=OPEN):
    """What Apple would answer: one version `named` in `states` (appVersionState,
    appStoreState), a live App Info and, unless `info` is None, one in `info`."""
    locales = ('ar-SA', 'en-US', 'en-GB', 'fr-FR')
    infos = [{'type': 'appInfos', 'id': 'INFO-LIVE', 'attributes': {'state': 'READY_FOR_DISTRIBUTION', 'appStoreState': 'READY_FOR_SALE'}}]
    if info:
        infos.append({'type': 'appInfos', 'id': 'INFO-NEXT', 'attributes': {'state': info, 'appStoreState': info}})
    out = {
        f'/v1/apps/{APP}': {'data': {'type': 'apps', 'id': APP, 'attributes': {}}},
        f'/v1/apps/{APP}/appStoreVersions': {'data': [{'type': 'appStoreVersions', 'id': 'VER', 'attributes': {
            'versionString': named, 'appVersionState': states[0], 'appStoreState': states[1], 'platform': 'IOS'}}]},
        f'/v1/apps/{APP}/appInfos': {'data': infos},
        '/v1/appStoreVersions/VER/appStoreVersionLocalizations': {'data': [
            {'type': 'appStoreVersionLocalizations', 'id': f'VL-{l}', 'attributes': {'locale': l}} for l in locales]},
        f'/v1/apps/{APP}/appPricePoints': {'data': [{'type': 'appPricePoints', 'id': 'FREE', 'attributes': {'customerPrice': '0.0'}}]},
        '/v1/territories': {'data': [{'type': 'territories', 'id': t} for t in ('USA', 'MAR', ss.NO_CHINA)]},
    }
    for i in infos:
        out[f"/v1/appInfos/{i['id']}/appInfoLocalizations"] = {'data': [
            {'type': 'appInfoLocalizations', 'id': f"IL-{i['id']}-{l}", 'attributes': {'locale': l}} for l in locales]}
    return out


class FakeApi(ss.Api):
    """Records every call. Only call() is replaced: need(), get() and all() are the real ones."""

    def __init__(self, reads):
        self.transport, self.read_only, self.writes = 'offline', False, 0
        self.reads, self.calls = reads, []

    def call(self, method, path, body=None):
        path = path.split('?', 1)[0]
        self.calls.append((method, path))
        if method == 'GET':
            return (200, self.reads[path]) if path in self.reads else (404, {'errors': []})
        self.writes += 1
        return (201 if method == 'POST' else 200), {'data': {'id': 'NEW', 'attributes': {}}}


def run(mode, flags, **kw):
    """One mode on the fake: (what it raised or None, the calls that are not GET)."""
    api, err = FakeApi(answers(**kw)), None
    with contextlib.redirect_stdout(io.StringIO()):
        try:
            if mode == 'settings':
                ss.settings(api, APP)
            elif mode == 'english':
                ss.english(api, APP, flags[mode])
            else:
                ss.locale_write(api, APP, mode, flags[mode])
        except ss.Failed as e:
            err = str(e)
    return err, [c for c in api.calls if c[0] != 'GET']


def cli(*args):
    r = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'store_setup.py'), *args], capture_output=True, text=True, encoding='utf-8')
    return r.returncode, r.stdout.strip(), r.stderr


def version_input(text):
    """The lines of the workflow's `version` input, comments left out."""
    m = re.search(r'^      version:\n((?:        .*\n)+)', text.replace('\r\n', '\n'), re.M)
    return [l.strip() for l in m.group(1).split('\n') if l.strip() and not l.strip().startswith('#')] if m else []


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    ss.VERSION = VERSION
    # The text rules and the committed approval flags have their own checks; a
    # draft listing on a branch must not turn this one red. So: the text as it
    # is, and flags of our own that hold each file's digest.
    ss.check_en, ss.check_locale = ss.en_text, ss.locale_text
    with tempfile.TemporaryDirectory() as tmp:
        flags = {}
        for mode in LISTING:
            flags[mode] = os.path.join(tmp, mode + '.approved')
            with open(flags[mode], 'w', encoding='utf-8') as fh:
                fh.write(ss.en_digest(ss.EN_FILE if mode == 'english' else ss.LOCALE_MODES[mode]['file']))

        print('== guard: refused, and nothing but GET recorded')
        cases = [(f'appVersionState {s}', s, dict(states=(s, OPEN))) for s in CLOSED]
        cases += [('appStoreState READY_FOR_SALE alone', 'READY_FOR_SALE', dict(states=(OPEN, 'READY_FOR_SALE'))),
                  ('no appVersionState', 'nothing written', dict(states=(None, OPEN))),
                  ('no such version', f'expected exactly one iOS version {VERSION}, found 0', dict(named='1.1'))]
        for mode in WRITERS:
            extra = [('no App Info but the live one', '0 App Info record(s) that are not live', dict(info=None))] if mode in LISTING else []
            for label, needle, kw in cases + extra:
                err, sent = run(mode, flags, **kw)
                ok(err is not None and needle in err and not sent,
                   f'{mode}, {label}: {"refused" if err else "NOT REFUSED"}, {len(sent)} write(s)' + (f', first {" ".join(sent[0])}' if sent else '') + (f': {err}' if err and needle not in err else ''))

        print('== control: an editable version goes through and is written')
        for mode in WRITERS:
            for state in ss.EDITABLE:
                err, sent = run(mode, flags, states=(state, state))
                ok(err is None and sent, f'{mode}, {state}: {len(sent)} write(s)' + (f', refused: {err}' if err else ''))

        print('== version: no default')
        absent = os.path.join(tmp, 'no-such-auth-file')
        for mode in (*WRITERS, 'screenshots', 'read', 'builds'):
            code, out, trace = cli(mode, '--app', APP, '--auth', absent)
            ok(code == 1 and f'--version is required for mode {mode}' in out and not trace,
               f'{mode} without --version: ' + (out.split('\n')[0] if out else 'NOT REFUSED, went on to: ' + (trace.strip().split('\n') or [''])[-1][:90]))
        code, out, trace = cli('english', '--app', APP, '--auth', absent, '--version', '')
        ok(code == 1 and 'is not a version string' in out and not trace, 'english with an empty --version: ' + out)
        # With a version named, the same command does get as far as the auth
        # file: the refusals above are about the version and nothing else.
        code, out, trace = cli('english', '--app', APP, '--auth', absent, '--version', VERSION)
        ok(code != 0 and 'FileNotFoundError' in trace, 'control: with --version the same command goes on to open the auth file')

    with open(WORKFLOW, encoding='utf-8') as fh:
        lines = version_input(fh.read())
    ok('required: true' in lines and not any(l.startswith('default:') for l in lines),
       'asc-store-setup.yml: the version input is required, with no default' + ('' if 'required: true' in lines else f': it says {[l for l in lines if not l.startswith("description")]}'))
    print(f'\n{fails} failure(s)')
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
