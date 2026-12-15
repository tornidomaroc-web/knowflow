"""
THE WEB KEYBOARD LEAVES THE PAGE WHERE IT WAS (iOS 1.1.1, Ask follow-up 7):
the steps ios-smoke.yml and ios-signed-in.yml run for one web-keyboard open
and close, and the assertions on their readings, in one place, so a forced
case can prove each assertion fails.

THE DEFECT THEY GUARD. With capacitor.config.ts `ios.contentInset:
'automatic'` (#241 to 1.1), UIKit gave the web view's scroll view the safe
area as an adjusted inset (59 pt top, 34 pt bottom on an iPhone 16). After
one open and close of a keyboard the WEB VIEW raised (a focused field), the
page stayed scrolled by the bottom inset (probe #385, run 49377373697,
iOS 26.2, the Ask page, readings A):

                   innerHeight  scrollTop  title top  tab bar bottom
    before              852          0         67          806
    keyboard open       449        403          -          403
    after the close     818         34         33          772   <- 3 s later the same

the title clipped under the status bar and the tab bar lifted 34 pt. With
'never' (readings B) every value after the close is the value before it.
A keyboard raised natively (a UITextField) left no shift in either build, so
the steps raise it from the page, as a student does: focus() on a field.

THE STEPS (`steps(kind)`), inserted into a workflow's steps.json by
`--insert KIND FILE --after STEP`:
  smoke  plants one 16 px textarea, fixed near the bottom where the Ask
         composer sits (the signed-out twins have no field down there), and
         focuses it; ios-smoke.yml runs it on the sign-up twin.
  ask    focuses the Ask composer's own textarea ([data-kf-composer]); never
         types a character and never sends, so nothing is asked of the AI.
Both read the same JSON before, with the keyboard up, just after the close
and after 3 s idle, and end by removing everything they added.

THE ASSERTIONS (`checks(by)`), each (ok, message, id):
  valid     the keyboard really came up: visualViewport.height fell by at
            least 250 pt while the field was focused (the probe's rule;
            an iPhone keyboard is about 300 to 410 pt);
  closed    the field lost focus at the close;
  innerH    innerHeight after the close (and idle) is the one before;
  fixed     a position:fixed bottom:0 marker ends where it ended before
            (the layout viewport's bottom, which carries the tab bar);
  tab       the tab bar's bottom is unchanged (Ask only: the signed-out
            twins have none);
  scroll    scrollTop is unchanged, and
  title     the title's top is unchanged, both only when the page fits in
            the viewport before the cycle (scrollHeight <= innerHeight + 1):
            a taller page may keep a scroll the keyboard gave it, which is
            WebKit revealing the field, not this defect. Ask always fits.
Tolerance 1 px: the defect is 34 pt.

`--self-test` feeds the #385 readings: B (never) passes, A (automatic)
fails innerH, tab, scroll and title, and one planted wrong reading per
assertion fails its own check.

Usage:
  python3 scripts/ios/keyboard_proof.py --insert smoke|ask STEPS.json --after STEP
  python3 scripts/ios/keyboard_proof.py --self-test
"""
import copy
import json
import sys

NAMES = ("kb-before", "kb-open", "kb-after", "kb-after-idle")
MIN_DROP = 250
TOL = 1.0

# One reading. Two invisible fixed markers (top and bottom of the layout
# viewport), the title, the tab bar, the scroll and both viewports.
READ = (
    "(function(){try{"
    "var mk=function(id,css){var e=document.getElementById(id);if(!e){e=document.createElement('div');e.id=id;e.setAttribute('aria-hidden','true');e.setAttribute('data-kf-kb','');e.style.cssText=css;document.body.appendChild(e)}return e};"
    "var t=mk('kf-kb-top','position:fixed;top:0;left:0;width:1px;height:1px;visibility:hidden;pointer-events:none');"
    "var b=mk('kf-kb-bottom','position:fixed;bottom:0;left:0;width:1px;height:1px;visibility:hidden;pointer-events:none');"
    "var se=document.scrollingElement||document.documentElement;var vv=window.visualViewport;"
    "var h=document.querySelector('main h1.kf-title')||document.querySelector('main h1')||document.querySelector('h1');var hr=h?h.getBoundingClientRect():null;"
    "var tb=document.querySelector('nav.kf-tabbar');var tr=tb?tb.getBoundingClientRect():null;"
    "var a=document.activeElement;"
    "return JSON.stringify({innerH:innerHeight,screenH:screen.height,vvH:vv?vv.height:null,scrollTop:se.scrollTop,scrollH:se.scrollHeight,"
    "fixedTop:t.getBoundingClientRect().top,fixedBottom:b.getBoundingClientRect().bottom,titleTop:hr?hr.top:null,tabBottom:tr?tr.bottom:null,"
    "active:a?a.tagName+(a.id?'#'+a.id:''):null,path:location.pathname})"
    "}catch(e){return JSON.stringify({error:String(e)})}})()"
)

PLANT = (
    "(function(){if(document.getElementById('kf-kb-field')){return 'already planted'}"
    "var f=document.createElement('textarea');f.id='kf-kb-field';f.setAttribute('data-kf-kb','');f.rows=1;"
    "f.style.cssText='position:fixed;left:16px;right:16px;bottom:calc(96px + env(safe-area-inset-bottom));height:48px;font-size:16px;z-index:2147483646';"
    "document.body.appendChild(f);return 'planted a textarea near the bottom'})()"
)

FOCUS = {
    "smoke": "(function(){var t=document.getElementById('kf-kb-field');if(!t){return 'no field'}t.focus();return 'focused '+(document.activeElement===t)})()",
    "ask": "(function(){var t=document.querySelector('[data-kf-composer] textarea');if(!t){return 'no composer textarea'}t.focus();return 'focused '+(document.activeElement===t)})()",
}

BLUR = "(function(){var a=document.activeElement;if(a&&a.blur){a.blur()}return 'blurred '+(a?a.tagName:'none')})()"

CLEAN = "(function(){var n=0;Array.prototype.slice.call(document.querySelectorAll('[data-kf-kb]')).forEach(function(e){e.remove();n++});return 'removed '+n})()"


def steps(kind):
    if kind not in FOCUS:
        raise SystemExit(f"unknown kind {kind!r}: smoke or ask")
    out = []
    if kind == "smoke":
        out.append({"name": "kb-plant", "wait": 500, "js": PLANT})
    out += [
        {"name": "kb-before", "wait": 1500, "js": READ},
        {"name": "kb-focus", "wait": 2500, "js": FOCUS[kind]},
        {"name": "kb-open", "wait": 300, "js": READ},
        {"name": "kb-blur", "wait": 2500, "js": BLUR},
        {"name": "kb-after", "wait": 300, "js": READ},
        {"name": "kb-after-idle", "wait": 3000, "js": READ},
        {"name": "kb-clean", "wait": 300, "js": CLEAN},
    ]
    return out


def insert(kind, path, after):
    s = json.load(open(path, encoding="utf-8"))
    names = [x.get("name") for x in s]
    if names.count(after) != 1:
        raise SystemExit(f"--after {after!r} is in {path} {names.count(after)} time(s), not once")
    if any(str(n).startswith("kb-") for n in names):
        raise SystemExit(f"{path} already holds kb- steps")
    i = names.index(after) + 1
    s[i:i] = steps(kind)
    json.dump(s, open(path, "w", encoding="utf-8"), ensure_ascii=False)
    print(f"inserted {len(steps(kind))} {kind} keyboard steps after {after} in {path}")


def _r(by, name):
    try:
        v = json.loads(str((by.get(name) or {}).get("result", "")))
        return v if isinstance(v, dict) else {}
    except Exception:
        return {}


def _same(a, b):
    return isinstance(a, (int, float)) and isinstance(b, (int, float)) and abs(a - b) <= TOL


def checks(by):
    b, o, a, i = (_r(by, n) for n in NAMES)
    focus = str((by.get("kb-focus") or {}).get("result", ""))
    out = []
    drop = (b.get("vvH") or 0) - (o.get("vvH") or 0) if isinstance(b.get("vvH"), (int, float)) and isinstance(o.get("vvH"), (int, float)) else None
    out.append((focus == "focused true" and drop is not None and drop >= MIN_DROP,
                f"kb. a web keyboard came up for the focused field: {focus}; visualViewport {b.get('vvH')} -> {o.get('vvH')} (drop {drop}, needs >= {MIN_DROP})", "valid"))
    out.append((not str(a.get("active") or "").startswith("TEXTAREA") and not str(i.get("active") or "").startswith("TEXTAREA"),
                f"kb. ...and it closed: active element after {a.get('active')}, idle {i.get('active')}", "closed"))
    fits = isinstance(b.get("scrollH"), (int, float)) and isinstance(b.get("innerH"), (int, float)) and b["scrollH"] <= b["innerH"] + TOL
    for tag, r in (("after the close", a), ("3 s later", i)):
        out.append((_same(r.get("innerH"), b.get("innerH")), f"kb. innerHeight {tag} is the one before: {b.get('innerH')} -> {r.get('innerH')} (screen {b.get('screenH')})", "innerH"))
        out.append((_same(r.get("fixedBottom"), b.get("fixedBottom")), f"kb. a fixed bottom:0 marker ends where it did {tag}: {b.get('fixedBottom')} -> {r.get('fixedBottom')}", "fixed"))
        if b.get("tabBottom") is not None:
            out.append((_same(r.get("tabBottom"), b.get("tabBottom")), f"kb. the tab bar's bottom {tag} is unchanged: {b.get('tabBottom')} -> {r.get('tabBottom')}", "tab"))
        if fits:
            out.append((_same(r.get("scrollTop"), b.get("scrollTop")), f"kb. scrollTop {tag} is unchanged (the page fits: scrollHeight {b.get('scrollH')} <= innerHeight {b.get('innerH')}): {b.get('scrollTop')} -> {r.get('scrollTop')}", "scroll"))
            if b.get("titleTop") is not None:
                out.append((_same(r.get("titleTop"), b.get("titleTop")), f"kb. the title's top {tag} is unchanged: {b.get('titleTop')} -> {r.get('titleTop')}", "title"))
    if not fits:
        print(f"info kb: the page is taller than the viewport (scrollHeight {b.get('scrollH')} > innerHeight {b.get('innerH')}), so its scroll and title are not compared; innerHeight and the fixed marker are")
    out.append((b.get("error") is None and a.get("error") is None, f"kb. the readings ran: {b.get('error') or a.get('error') or 'no error'}", "ran"))
    return out


# The #385 readings (run 49377373697, Ask, iPhone 16, iOS 26.2, c1).
# fixedBottom was not read by the probe; the layout viewport's bottom is
# innerHeight there (the tab bar moved by the same 34 pt), so it is set so.
def _row(name, result):
    return {"step": name, "result": json.dumps(result)}


def _readings(build):
    before = {"innerH": 852, "screenH": 852, "vvH": 852, "scrollTop": 0, "scrollH": 852, "fixedTop": 0, "fixedBottom": 852, "titleTop": 67, "tabBottom": 806, "active": "BODY", "path": "/ar/preview/ask"}
    opened = dict(before, innerH=449, vvH=449, scrollTop=403, fixedBottom=449, titleTop=-336, tabBottom=403, active="TEXTAREA")
    if build == "A":
        after = dict(before, innerH=818, vvH=818, scrollTop=34, fixedBottom=818, titleTop=33, tabBottom=772)
    else:
        after = dict(before)
    by = {
        "kb-before": _row("kb-before", before),
        "kb-focus": {"step": "kb-focus", "result": "focused true"},
        "kb-open": _row("kb-open", opened),
        "kb-after": _row("kb-after", after),
        "kb-after-idle": _row("kb-after-idle", dict(after)),
    }
    return by


def _set(by, name, **kw):
    by = copy.deepcopy(by)
    r = json.loads(by[name]["result"])
    r.update(kw)
    by[name]["result"] = json.dumps(r)
    return by


def self_test():
    fails = []
    good = _readings("B")
    bad_good = [(m, i) for ok, m, i in checks(good) if not ok]
    if bad_good:
        fails.append(f"B (never) must pass every check: {bad_good}")
    a = _readings("A")
    failed_a = {i for ok, m, i in checks(a) if not ok}
    for want in ("innerH", "fixed", "tab", "scroll", "title"):
        if want not in failed_a:
            fails.append(f"A (automatic, the #385 numbers) must fail {want}; it failed {sorted(failed_a)}")
    planted = {
        "valid": _set(good, "kb-open", vvH=700),
        "closed": _set(good, "kb-after", active="TEXTAREA#kf-kb-field"),
        "innerH": _set(good, "kb-after-idle", innerH=818),
        "fixed": _set(good, "kb-after", fixedBottom=818),
        "tab": _set(good, "kb-after", tabBottom=772),
        "scroll": _set(good, "kb-after", scrollTop=34),
        "title": _set(good, "kb-after", titleTop=33),
        "ran": _set(good, "kb-before", error="TypeError"),
    }
    planted["valid-focus"] = copy.deepcopy(good)
    planted["valid-focus"]["kb-focus"]["result"] = "no composer textarea"
    for case, by in planted.items():
        want = case.split("-")[0]
        got = {i for ok, m, i in checks(by) if not ok}
        if want not in got:
            fails.append(f"planted {case}: check {want} did not fail (failed {sorted(got)})")
    # A tall page: scroll and title are not compared, innerH still is.
    tall = _set(_set(good, "kb-before", scrollH=1400), "kb-after", scrollTop=120, titleTop=-53)
    if any(not ok for ok, m, i in checks(tall)):
        fails.append("a tall page that keeps a scroll after the close must pass (scroll and title are not compared there)")
    tall_bad = _set(tall, "kb-after", innerH=818)
    if "innerH" not in {i for ok, m, i in checks(tall_bad) if not ok}:
        fails.append("a tall page must still fail on innerHeight")
    # The inserted steps: names, order and kinds.
    for kind, first in (("smoke", "kb-plant"), ("ask", "kb-before")):
        st = steps(kind)
        names = [x["name"] for x in st]
        if names[0] != first or names[-1] != "kb-clean" or not all(n in names for n in NAMES) or "kb-focus" not in names:
            fails.append(f"steps({kind}) order is {names}")
        if any(".value" in x["js"] or "click(" in x["js"] or "dispatchEvent" in x["js"] for x in st):
            fails.append(f"steps({kind}) writes a value or clicks: the cycle must never type or send")
    n = len(planted) + 4
    for f in fails:
        print("FAIL " + f)
    if fails:
        sys.exit(1)
    print(f"self-test: {n} forced case(s), all caught; the never readings pass")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if sys.argv[1:2] == ["--self-test"]:
        self_test()
    elif sys.argv[1:2] == ["--insert"] and len(sys.argv) == 6 and sys.argv[4] == "--after":
        insert(sys.argv[2], sys.argv[3], sys.argv[5])
    else:
        sys.exit(__doc__)
