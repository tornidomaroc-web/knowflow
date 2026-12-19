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

WITH THE KEYBOARD UP (big item 10, Ask follow-up 8), on a page that has the
Ask composer (the `ask` kind; the sign-up twin has none and is not judged).
ios-signed-in run 50442251283 (390 x 844, shell 2, main 52b4f69) read, with
the keyboard up: scrollTop 403, a fixed top:0 marker at -403, the title at
-348, the tab bar's bottom at 395 of a 441 pt visual viewport, the composer's
row ending at 303: the page scrolled by the keyboard's height, its top under
the status bar, the tab bar and 46 pt between the composer and the keyboard.
src/components/agent/ask-keyboard.ts and globals.css make the page as tall as
what the keyboard leaves. The assertions on the kb-open reading:
  page        scrollTop and the fixed top:0 marker are where they were before
              (and visualViewport.offsetTop is 0): the page did not move;
  top         the Ask column starts where it did, at or under the top inset:
              nothing is drawn under the status bar;
  composer    the composer's row ends 0 to GAP_MAX pt above the visual
              viewport's bottom (the keyboard's top): nothing stands between;
  tabgone     below 768 pt wide, the tab bar is not drawn;
  titlewhole  the title is not drawn, or is whole where it was: never cut;
  thread      the conversation keeps at least THREAD_MIN pt, under the inset;
and after the close: cleared (the keyboard state is off <html>).
A kb-range step then asks the page to scroll as far as it goes and puts it
back: printed as information (what a programmatic scroll may do under a
keyboard is WebKit's; the drag is AskScrollLock's and design-c check 42's).

A second cycle takes a prefix (`--prefix kbar`, the Arabic Ask screen): the
steps are then kbar-before ... and `checks(by, "kbar")` reads them.

`--self-test` feeds the #385 readings: B (never) passes, A (automatic)
fails innerH, tab, scroll and title, and one planted wrong reading per
assertion fails its own check; then the keyboard-up readings: main's (run
50442251283) must fail page, top, composer, tabgone and titlewhole, the
fixed layout's must pass, and one planted wrong reading per assertion fails.

`--judge FILE` reads {case: {step: {"result": reading}}} and prints
{case: [[ok, message, id], ...]}: scripts/design-c/askkeyboard.mjs (check 47)
judges its drawn keyboard with these same assertions, not a copy of them.

Usage:
  python3 scripts/ios/keyboard_proof.py --insert smoke|ask STEPS.json --after STEP [--prefix kbar]
  python3 scripts/ios/keyboard_proof.py --judge FILE
  python3 scripts/ios/keyboard_proof.py --read-js   (the reading, as the steps run it)
  python3 scripts/ios/keyboard_proof.py --self-test
"""
import copy
import json
import sys

NAMES = ("kb-before", "kb-open", "kb-after", "kb-after-idle")
MIN_DROP = 250
TOL = 1.0
# The composer's row ends at the card's edge, 8 pt (main's padding with the
# keyboard up) above the keyboard; main left 138 (run 50442251283).
GAP_MAX = 24
# The least conversation worth having over a keyboard: two lines and a half.
THREAD_MIN = 60
PHONE_BELOW = 768


def names(prefix="kb"):
    return tuple(f"{prefix}-{x}" for x in ("before", "open", "after", "after-idle"))


# One reading. Two invisible fixed markers (top and bottom of the layout
# viewport), the title, the tab bar, the scroll and both viewports.
READ = (
    "(function(){try{"
    "var mk=function(id,css){var e=document.getElementById(id);if(!e){e=document.createElement('div');e.id=id;e.setAttribute('aria-hidden','true');e.setAttribute('data-kf-kb','');e.style.cssText=css;document.body.appendChild(e)}return e};"
    "var t=mk('kf-kb-top','position:fixed;top:0;left:0;width:1px;height:1px;box-sizing:content-box;padding-top:env(safe-area-inset-top);visibility:hidden;pointer-events:none');"
    "var b=mk('kf-kb-bottom','position:fixed;bottom:0;left:0;width:1px;height:1px;visibility:hidden;pointer-events:none');"
    "var se=document.scrollingElement||document.documentElement;var vv=window.visualViewport;"
    "var h=document.querySelector('main h1.kf-title')||document.querySelector('main h1')||document.querySelector('h1');var hr=h?h.getBoundingClientRect():null;"
    "var tb=document.querySelector('nav.kf-tabbar');var tr=tb?tb.getBoundingClientRect():null;"
    "var a=document.activeElement;"
    "var st=parseFloat(getComputedStyle(t).paddingTop);"
    "var col=document.querySelector('[data-kf-ask-col]');var cr=col?col.getBoundingClientRect():null;"
    "var cp=document.querySelector('[data-kf-ask-col] [data-kf-composer]');var pr=cp?cp.getBoundingClientRect():null;"
    "var th=document.querySelector('[data-kf-ask-col] [data-kf-thread]');var hh=th?th.getBoundingClientRect():null;"
    "return JSON.stringify({innerH:innerHeight,screenH:screen.height,vvH:vv?vv.height:null,scrollTop:se.scrollTop,scrollH:se.scrollHeight,"
    "fixedTop:t.getBoundingClientRect().top,fixedBottom:b.getBoundingClientRect().bottom,titleTop:hr?hr.top:null,tabBottom:tr?tr.bottom:null,"
    "innerW:innerWidth,vvTop:vv?vv.offsetTop:null,safeTop:isNaN(st)?null:st,colTop:cr?cr.top:null,compTop:pr?pr.top:null,compBottom:pr?pr.bottom:null,"
    "threadTop:hh?hh.top:null,threadH:hh?hh.height:null,threadScroll:th?th.scrollTop:null,titleH:hr?hr.height:null,tabH:tr?tr.height:null,kbOn:document.documentElement.hasAttribute('data-kf-keyboard'),"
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

# How far the page goes when asked to scroll, with the keyboard up; put back.
RANGE = (
    "(function(){try{var se=document.scrollingElement||document.documentElement;var y=se.scrollTop;window.scrollTo(0,100000);var r=se.scrollTop;window.scrollTo(0,y);"
    "return 'range '+r+' from '+y}catch(e){return 'error '+String(e)}})()"
)

BLUR = "(function(){var a=document.activeElement;if(a&&a.blur){a.blur()}return 'blurred '+(a?a.tagName:'none')})()"

CLEAN = "(function(){var n=0;Array.prototype.slice.call(document.querySelectorAll('[data-kf-kb]')).forEach(function(e){e.remove();n++});return 'removed '+n})()"


def steps(kind, prefix="kb"):
    if kind not in FOCUS:
        raise SystemExit(f"unknown kind {kind!r}: smoke or ask")
    p = prefix
    out = []
    if kind == "smoke":
        out.append({"name": f"{p}-plant", "wait": 500, "js": PLANT})
    out += [
        {"name": f"{p}-before", "wait": 1500, "js": READ},
        {"name": f"{p}-focus", "wait": 2500, "js": FOCUS[kind]},
        {"name": f"{p}-open", "wait": 300, "js": READ},
    ]
    if kind == "ask":
        out.append({"name": f"{p}-range", "wait": 300, "js": RANGE})
    out += [
        {"name": f"{p}-blur", "wait": 2500, "js": BLUR},
        {"name": f"{p}-after", "wait": 300, "js": READ},
        {"name": f"{p}-after-idle", "wait": 3000, "js": READ},
        {"name": f"{p}-clean", "wait": 300, "js": CLEAN},
    ]
    return out


def insert(kind, path, after, prefix="kb"):
    if not prefix.isalnum():
        raise SystemExit(f"--prefix {prefix!r} must be letters and digits")
    s = json.load(open(path, encoding="utf-8"))
    have = [x.get("name") for x in s]
    if have.count(after) != 1:
        raise SystemExit(f"--after {after!r} is in {path} {have.count(after)} time(s), not once")
    if any(str(n).startswith(prefix + "-") for n in have):
        raise SystemExit(f"{path} already holds {prefix}- steps")
    i = have.index(after) + 1
    s[i:i] = steps(kind, prefix)
    json.dump(s, open(path, "w", encoding="utf-8"), ensure_ascii=False)
    print(f"inserted {len(steps(kind, prefix))} {kind} keyboard steps ({prefix}-) after {after} in {path}")


def _r(by, name):
    try:
        v = json.loads(str((by.get(name) or {}).get("result", "")))
        return v if isinstance(v, dict) else {}
    except Exception:
        return {}


def _same(a, b):
    return isinstance(a, (int, float)) and isinstance(b, (int, float)) and abs(a - b) <= TOL


def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def open_checks(b, o, p="kb"):
    """The keyboard-up reading against the one before; nothing where the page has no Ask composer."""
    if not _num(o.get("compBottom")) or not _num(b.get("compBottom")):
        return []
    out = []
    still = _same(o.get("scrollTop"), b.get("scrollTop")) and _same(o.get("fixedTop"), b.get("fixedTop")) and (o.get("vvTop") is None or _same(o.get("vvTop"), 0))
    out.append((still, f"{p}. with the keyboard up the page has not moved: scrollTop {b.get('scrollTop')} -> {o.get('scrollTop')}, a fixed top:0 marker {b.get('fixedTop')} -> {o.get('fixedTop')}, visualViewport.offsetTop {o.get('vvTop')}", "page"))
    top = _same(o.get("colTop"), b.get("colTop")) and _num(o.get("safeTop")) and o["colTop"] >= o["safeTop"] - TOL
    out.append((top, f"{p}. ...nothing is under the status bar: the Ask column starts at {o.get('colTop')} (before {b.get('colTop')}), the top inset is {o.get('safeTop')}", "top"))
    gap = o["vvH"] - o["compBottom"] if _num(o.get("vvH")) else None
    out.append((gap is not None and -TOL <= gap <= GAP_MAX, f"{p}. ...the composer sits on the keyboard: its row ends at {o.get('compBottom')} of a {o.get('vvH')} pt visual viewport (gap {gap}, 0 to {GAP_MAX})", "composer"))
    if _num(b.get("innerW")) and b["innerW"] < PHONE_BELOW and _num(b.get("tabH")) and b["tabH"] > 0:
        out.append((_num(o.get("tabH")) and o["tabH"] <= TOL, f"{p}. ...the tab bar is not drawn (width {b.get('innerW')}): its height {b.get('tabH')} -> {o.get('tabH')}", "tabgone"))
    if _num(b.get("titleH")) and b["titleH"] > 0:
        gone = _num(o.get("titleH")) and o["titleH"] <= TOL
        whole = _same(o.get("titleTop"), b.get("titleTop")) and _same(o.get("titleH"), b.get("titleH"))
        out.append((gone or whole, f"{p}. ...the title is not drawn, or whole where it was, never cut: top {b.get('titleTop')} -> {o.get('titleTop')}, height {b.get('titleH')} -> {o.get('titleH')}", "titlewhole"))
    room = _num(o.get("threadH")) and o["threadH"] >= THREAD_MIN and _num(o.get("threadTop")) and _num(o.get("safeTop")) and o["threadTop"] >= o["safeTop"] - TOL
    out.append((room, f"{p}. ...the conversation keeps its room: {o.get('threadH')} pt from {o.get('threadTop')} (needs >= {THREAD_MIN}, under the inset {o.get('safeTop')})", "thread"))
    return out


def checks(by, prefix="kb"):
    p = prefix
    b, o, a, i = (_r(by, n) for n in names(p))
    focus = str((by.get(f"{p}-focus") or {}).get("result", ""))
    out = []
    drop = (b.get("vvH") or 0) - (o.get("vvH") or 0) if isinstance(b.get("vvH"), (int, float)) and isinstance(o.get("vvH"), (int, float)) else None
    out.append((focus == "focused true" and drop is not None and drop >= MIN_DROP,
                f"{p}. a web keyboard came up for the focused field: {focus}; visualViewport {b.get('vvH')} -> {o.get('vvH')} (drop {drop}, needs >= {MIN_DROP})", "valid"))
    out.append((not str(a.get("active") or "").startswith("TEXTAREA") and not str(i.get("active") or "").startswith("TEXTAREA"),
                f"{p}. ...and it closed: active element after {a.get('active')}, idle {i.get('active')}", "closed"))
    out += open_checks(b, o, p)
    rng = str((by.get(f"{p}-range") or {}).get("result", ""))
    if rng:
        print(f"info {p}: asked to scroll as far as it goes with the keyboard up, the page answered: {rng}")
    fits = isinstance(b.get("scrollH"), (int, float)) and isinstance(b.get("innerH"), (int, float)) and b["scrollH"] <= b["innerH"] + TOL
    for tag, r in (("after the close", a), ("3 s later", i)):
        out.append((_same(r.get("innerH"), b.get("innerH")), f"{p}. innerHeight {tag} is the one before: {b.get('innerH')} -> {r.get('innerH')} (screen {b.get('screenH')})", "innerH"))
        out.append((_same(r.get("fixedBottom"), b.get("fixedBottom")), f"{p}. a fixed bottom:0 marker ends where it did {tag}: {b.get('fixedBottom')} -> {r.get('fixedBottom')}", "fixed"))
        if b.get("tabBottom") is not None:
            out.append((_same(r.get("tabBottom"), b.get("tabBottom")), f"{p}. the tab bar's bottom {tag} is unchanged: {b.get('tabBottom')} -> {r.get('tabBottom')}", "tab"))
        if fits:
            out.append((_same(r.get("scrollTop"), b.get("scrollTop")), f"{p}. scrollTop {tag} is unchanged (the page fits: scrollHeight {b.get('scrollH')} <= innerHeight {b.get('innerH')}): {b.get('scrollTop')} -> {r.get('scrollTop')}", "scroll"))
            if b.get("titleTop") is not None:
                out.append((_same(r.get("titleTop"), b.get("titleTop")), f"{p}. the title's top {tag} is unchanged: {b.get('titleTop')} -> {r.get('titleTop')}", "title"))
    if _num(b.get("threadScroll")):
        out.append((_same(a.get("threadScroll"), b.get("threadScroll")) and _same(i.get("threadScroll"), b.get("threadScroll")),
                    f"{p}. the conversation is where it was after the close: its scrollTop {b.get('threadScroll')} -> {a.get('threadScroll')}, idle {i.get('threadScroll')}", "threadback"))
    if _num(b.get("compBottom")):
        out.append((a.get("kbOn") is not True and i.get("kbOn") is not True, f"{p}. the keyboard state is off the page after the close: {a.get('kbOn')}, idle {i.get('kbOn')}", "cleared"))
    if not fits:
        print(f"info {p}: the page is taller than the viewport (scrollHeight {b.get('scrollH')} > innerHeight {b.get('innerH')}), so its scroll and title are not compared; innerHeight and the fixed marker are")
    out.append((b.get("error") is None and a.get("error") is None, f"{p}. the readings ran: {b.get('error') or a.get('error') or 'no error'}", "ran"))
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


# The Ask screen at 390 x 844, shell 2. `fixed` False: main 52b4f69 as run
# 50442251283 read it (scrollTop, the fixed marker, the title, the tab bar
# and both viewports are that run's readings; the column, the composer's row
# and the conversation are 21-kb-open.png's, px / 3). True: the same screen
# laid out by ask-keyboard.ts, by its sums (column 55 to 433, title and tab
# bar not drawn); a simulator run replaces these with readings.
def _ask_readings(fixed):
    before = {"innerH": 844, "screenH": 844, "vvH": 844, "scrollTop": 0, "scrollH": 844, "fixedTop": 0, "fixedBottom": 844, "titleTop": 55, "tabBottom": 798,
              "innerW": 390, "vvTop": 0, "safeTop": 47, "colTop": 55, "compTop": 604, "compBottom": 706, "threadTop": 236, "threadH": 368, "threadScroll": 0, "titleH": 41, "tabH": 68,
              "kbOn": False, "active": "DIV", "path": "/en/dashboard/agent"}
    if fixed:
        opened = dict(before, innerH=441, vvH=441, fixedBottom=441, titleTop=0, titleH=0, tabBottom=0, tabH=0, compTop=331, compBottom=433, threadTop=123, threadH=208, kbOn=True, active="TEXTAREA")
    else:
        opened = dict(before, innerH=441, vvH=441, scrollTop=403, fixedTop=-403, fixedBottom=441, titleTop=-348, tabBottom=395, colTop=-348, compTop=201, compBottom=303, threadTop=-167, active="TEXTAREA")
    after = dict(before, active="BODY")
    return {
        "kb-before": _row("kb-before", before),
        "kb-focus": {"step": "kb-focus", "result": "focused true"},
        "kb-open": _row("kb-open", opened),
        "kb-range": {"step": "kb-range", "result": "range 0 from 0" if fixed else "range 403 from 403"},
        "kb-after": _row("kb-after", after),
        "kb-after-idle": _row("kb-after-idle", dict(after)),
    }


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
    # WITH THE KEYBOARD UP. Main's reading (run 50442251283) must fail; the fixed layout's must pass.
    main_up = _ask_readings(False)
    failed_main = {i for ok, m, i in checks(main_up) if not ok}
    for want in ("page", "top", "composer", "tabgone", "titlewhole"):
        if want not in failed_main:
            fails.append(f"main's keyboard-up reading (run 50442251283) must fail {want}; it failed {sorted(failed_main)}")
    fixed = _ask_readings(True)
    bad_fixed = [(m, i) for ok, m, i in checks(fixed) if not ok]
    if bad_fixed:
        fails.append(f"the fixed keyboard-up layout must pass every check: {bad_fixed}")
    if [i for ok, m, i in checks(_readings("B")) if i in ("page", "top", "composer", "tabgone", "titlewhole", "thread", "cleared", "threadback")]:
        fails.append("a page with no Ask composer must not be judged with the keyboard up")
    up = {
        "page": _set(fixed, "kb-open", scrollTop=12),
        "page-fixed": _set(fixed, "kb-open", fixedTop=-12),
        "page-offset": _set(fixed, "kb-open", vvTop=12),
        "top": _set(fixed, "kb-open", colTop=43),
        "top-inset": _set(_set(fixed, "kb-before", colTop=40), "kb-open", colTop=40),
        "composer": _set(fixed, "kb-open", compBottom=403),
        "composer-under": _set(fixed, "kb-open", compBottom=450),
        "tabgone": _set(fixed, "kb-open", tabH=68),
        "titlewhole": _set(fixed, "kb-open", titleH=41, titleTop=30),
        "thread": _set(fixed, "kb-open", threadH=20),
        "cleared": _set(fixed, "kb-after-idle", kbOn=True),
        "threadback": _set(fixed, "kb-after", threadScroll=160),
    }
    for case, by in up.items():
        want = case.split("-")[0]
        got = {i for ok, m, i in checks(by) if not ok}
        if want not in got:
            fails.append(f"planted {case}: check {want} did not fail (failed {sorted(got)})")
    # The title kept whole where it was (a tablet) passes; a tablet's tab bar is not asked for.
    kept = _set(_set(fixed, "kb-open", titleH=41, titleTop=55, tabH=68), "kb-before", innerW=820)
    if any(not ok for ok, m, i in checks(kept)):
        fails.append("a title kept whole where it was, at 820 pt wide, must pass")
    # A second cycle under its own prefix reads its own steps.
    ar = {k.replace("kb-", "kbar-", 1): v for k, v in main_up.items()}
    if "composer" not in {i for ok, m, i in checks(ar, "kbar") if not ok} or not all(m.startswith("kbar. ") for ok, m, i in checks(ar, "kbar")):
        fails.append("checks(by, 'kbar') must read the kbar- steps")
    # The inserted steps: names, order and kinds.
    for kind, first, prefix in (("smoke", "kb-plant", "kb"), ("ask", "kb-before", "kb"), ("ask", "kbar-before", "kbar")):
        st = steps(kind, prefix)
        got = [x["name"] for x in st]
        if got[0] != first or got[-1] != f"{prefix}-clean" or not all(n in got for n in names(prefix)) or f"{prefix}-focus" not in got:
            fails.append(f"steps({kind}, {prefix}) order is {got}")
        if (f"{prefix}-range" in got) != (kind == "ask") or (kind == "ask" and got.index(f"{prefix}-range") != got.index(f"{prefix}-open") + 1):
            fails.append(f"steps({kind}, {prefix}): the range step belongs right after the keyboard-up reading, on Ask only: {got}")
        if any(".value" in x["js"] or "click(" in x["js"] or "dispatchEvent" in x["js"] for x in st):
            fails.append(f"steps({kind}) writes a value or clicks: the cycle must never type or send")
    n = len(planted) + 4 + len(up) + 5
    for f in fails:
        print("FAIL " + f)
    if fails:
        sys.exit(1)
    print(f"self-test: {n} forced case(s), all caught; the never readings pass")


def judge(path):
    import contextlib
    import io
    cases = json.load(open(path, encoding="utf-8"))
    out = {}
    for case, by in cases.items():
        with contextlib.redirect_stdout(io.StringIO()):
            out[case] = [[bool(ok), msg, cid] for ok, msg, cid in checks(by)]
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if sys.argv[1:2] == ["--self-test"]:
        self_test()
    elif sys.argv[1:] == ["--read-js"]:
        print(READ)
    elif sys.argv[1:2] == ["--judge"] and len(sys.argv) == 3:
        judge(sys.argv[2])
    elif sys.argv[1:2] == ["--insert"] and len(sys.argv) == 6 and sys.argv[4] == "--after":
        insert(sys.argv[2], sys.argv[3], sys.argv[5])
    elif sys.argv[1:2] == ["--insert"] and len(sys.argv) == 8 and sys.argv[4] == "--after" and sys.argv[6] == "--prefix":
        insert(sys.argv[2], sys.argv[3], sys.argv[5], sys.argv[7])
    else:
        sys.exit(__doc__)
