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

THE OTHER TEXT FIELDS (big item 10, B3; src/lib/field-keyboard.ts). A kind of
FIELD_KINDS (login, signup, new, sheet, forgot, reset, delete, rename) names
one screen's fields and the button that finishes them. Its cycle marks them
(`-pick`), focuses the first, reads, focuses the last WITHOUT closing the
keyboard, reads again (`-open2`), and closes; it never types and never taps the
button. `field_checks(by, prefix, kind)`:
  valid       as above, for both fields;
  page        the page did not move: a fixed top:0 marker is where it was and
              visualViewport.offsetTop is 0;
  field       the focused field is whole between the top inset and the
              keyboard, and nothing covers its middle;
  button      so is the button;
  statusbar   nothing of the page is under the clock: what scrolls starts
              under the inset, or the app's own scrim covers it;
  nogap       what scrolls ends at the keyboard, 0 to GAP_MAX;
  tabgone     below 768 pt wide the tab bar is not drawn;
  titlewhole  a title the screen keeps ([data-kf-kb-title]) is whole or gone;
and with no keyboard, before the cycle, on login and sign-up:
  rest        the app icon starts at or under the top inset (the status bar
              and the Dynamic Island), read as if the page were at its top;
and after the close, always (a tall page too, which `checks` lets off):
  innerH, fixed, tab, scroll, title, fieldback, closed, cleared.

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
  python3 scripts/ios/keyboard_proof.py --insert login|signup|new|sheet|... STEPS.json --after STEP --prefix P
  python3 scripts/ios/keyboard_proof.py --judge FILE
  python3 scripts/ios/keyboard_proof.py --judge-fields FILE   ({case: {"kind": KIND, "by": {step: ...}}})
  python3 scripts/ios/keyboard_proof.py --field-js   ({kind: {"pick": js, "focus": js, "focus2": js or null}})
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
    "var h=document.querySelector('[data-kf-kb-title]')||document.querySelector('main h1.kf-title')||document.querySelector('main h1')||document.querySelector('h1');var hr=h?h.getBoundingClientRect():null;"
    "var tb=document.querySelector('nav.kf-tabbar');var tr=tb?tb.getBoundingClientRect():null;"
    "var a=document.activeElement;"
    "var st=parseFloat(getComputedStyle(t).paddingTop);"
    "var col=document.querySelector('[data-kf-ask-col]');var cr=col?col.getBoundingClientRect():null;"
    "var cp=document.querySelector('[data-kf-ask-col] [data-kf-composer]');var pr=cp?cp.getBoundingClientRect():null;"
    "var th=document.querySelector('[data-kf-ask-col] [data-kf-thread]');var hh=th?th.getBoundingClientRect():null;"
    "var rc=function(e){return e?e.getBoundingClientRect():null};"
    "var hit=function(e,q){if(!e||!q){return null}var x=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2);return !!x&&(x===e||e.contains(x))};"
    "var fl=a&&a.hasAttribute&&a.hasAttribute('data-kf-proof-field')?a:document.querySelector('[data-kf-proof-field]');var fr=rc(fl);"
    "var bt=document.querySelector('[data-kf-proof-button]');var br=rc(bt);"
    "var sc=document.querySelector('[data-kf-kb-on]');var sr=rc(sc);var tfr=rc(document.querySelector('.kf-topfade'));var ir=rc(document.querySelector('[data-kf-kb-page] form img'));"
    "return JSON.stringify({innerH:innerHeight,screenH:screen.height,vvH:vv?vv.height:null,scrollTop:se.scrollTop,scrollH:se.scrollHeight,"
    "fixedTop:t.getBoundingClientRect().top,fixedBottom:b.getBoundingClientRect().bottom,titleTop:hr?hr.top:null,tabBottom:tr?tr.bottom:null,"
    "innerW:innerWidth,vvTop:vv?vv.offsetTop:null,safeTop:isNaN(st)?null:st,colTop:cr?cr.top:null,compTop:pr?pr.top:null,compBottom:pr?pr.bottom:null,"
    "threadTop:hh?hh.top:null,threadH:hh?hh.height:null,threadScroll:th?th.scrollTop:null,titleH:hr?(getComputedStyle(h).visibility==='hidden'?0:hr.height):null,tabH:tr?tr.height:null,kbOn:document.documentElement.hasAttribute('data-kf-keyboard'),"
    "fldTop:fr?fr.top:null,fldBottom:fr?fr.bottom:null,fldHit:hit(fl,fr),btnTop:br?br.top:null,btnBottom:br?br.bottom:null,btnHit:hit(bt,br),"
    "scopeTop:sr?sr.top:null,scopeBottom:sr?sr.bottom:null,scopeOn:!!sc,iconTop:ir?ir.top:null,fadeTop:tfr?tfr.top:null,fadeH:tfr?tfr.height:null,titleKept:!!(h&&h.hasAttribute('data-kf-kb-title')),"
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

# One screen's fields (the first and the last in the form) and the button that
# finishes them. The selectors are the screens' own, never the fix's markers,
# so main's page is read the same way.
FIELD_KINDS = {
    "login": ("form input", "form button[type=submit]"),
    "signup": ("form input", "form button[type=submit]"),
    "forgot": ("form input", "form button[type=submit]"),
    "reset": ("form input", "form button[type=submit]"),
    "new": ("main form input,main form textarea", "main form button[type=submit]"),
    "sheet": ("[role=dialog] [data-kf-subject-name]", "[role=dialog] [data-kf-subject-save]"),
    "delete": ("#confirm-email", "[data-kf-delete-card] button"),
    "rename": ("[data-rename-row] input", None),
}


def pick_js(kind):
    fields, button = FIELD_KINDS[kind]
    # Delete's own button takes no touch until the address is typed, so its row is read.
    # The rename panel's Save: the first button of the panel the field is in.
    b = f"document.querySelector({json.dumps(button)})" if button else "f[0].closest('.kf-well').querySelector('button')"
    return (
        "(function(){var f=Array.prototype.slice.call(document.querySelectorAll(" + json.dumps(fields) + "));"
        "if(!f.length){return 'no field'}" + ("f=[f[0]];" if kind == "rename" else "") +
        "var b=" + b + ";if(!b){return 'no button'}" + ("b=b.parentElement;" if kind == "delete" else "") +
        "f[0].setAttribute('data-kf-proof-field','1');if(f.length>1){f[f.length-1].setAttribute('data-kf-proof-field','2')}"
        "b.setAttribute('data-kf-proof-button','');return 'picked '+f.length})()"
    )


def focus_js(n):
    return (
        "(function(){var t=document.querySelector('[data-kf-proof-field=\"" + str(n) + "\"]');"
        "if(!t){return 'no field'}t.focus();return 'focused '+(document.activeElement===t)})()"
    )


TWO_FIELDS = ("login", "signup", "new")

UNPICK = (
    "(function(){Array.prototype.slice.call(document.querySelectorAll('[data-kf-proof-field],[data-kf-proof-button]')).forEach(function(e){"
    "e.removeAttribute('data-kf-proof-field');e.removeAttribute('data-kf-proof-button')});"
)

# How far the page goes when asked to scroll, with the keyboard up; put back.
RANGE = (
    "(function(){try{var se=document.scrollingElement||document.documentElement;var y=se.scrollTop;window.scrollTo(0,100000);var r=se.scrollTop;window.scrollTo(0,y);"
    "return 'range '+r+' from '+y}catch(e){return 'error '+String(e)}})()"
)

BLUR = "(function(){var a=document.activeElement;if(a&&a.blur){a.blur()}return 'blurred '+(a?a.tagName:'none')})()"

CLEAN = "(function(){var n=0;Array.prototype.slice.call(document.querySelectorAll('[data-kf-kb]')).forEach(function(e){e.remove();n++});return 'removed '+n})()"


def field_steps(kind, p):
    out = [
        {"name": f"{p}-pick", "wait": 300, "js": pick_js(kind)},
        {"name": f"{p}-before", "wait": 800, "js": READ},
        {"name": f"{p}-focus", "wait": 2500, "js": focus_js(1)},
        {"name": f"{p}-open", "wait": 300, "js": READ},
    ]
    if kind in TWO_FIELDS:
        out += [
            {"name": f"{p}-focus2", "wait": 1500, "js": focus_js(2)},
            {"name": f"{p}-open2", "wait": 300, "js": READ},
        ]
    return out + [
        {"name": f"{p}-blur", "wait": 2500, "js": BLUR},
        {"name": f"{p}-after", "wait": 300, "js": READ},
        {"name": f"{p}-after-idle", "wait": 1500, "js": READ},
        {"name": f"{p}-clean", "wait": 300, "js": UNPICK + CLEAN[len("(function(){"):]},
    ]


def steps(kind, prefix="kb"):
    if kind in FIELD_KINDS:
        return field_steps(kind, prefix)
    if kind not in FOCUS:
        raise SystemExit(f"unknown kind {kind!r}: smoke, ask or one of {', '.join(FIELD_KINDS)}")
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


def field_checks(by, p, kind):
    """One field cycle of the app's other text-field screens (FIELD_KINDS)."""
    b, a, i = (_r(by, f"{p}-{n}") for n in ("before", "after", "after-idle"))
    out = []
    pairs = [("focus", "open", "the first field")]
    if kind in TWO_FIELDS:
        pairs.append(("focus2", "open2", "the last field"))
    phone = _num(b.get("innerW")) and b["innerW"] < PHONE_BELOW
    if kind in ("login", "signup"):
        icon = b["iconTop"] + b["scrollTop"] if _num(b.get("iconTop")) and _num(b.get("scrollTop")) else None
        out.append((icon is not None and _num(b.get("safeTop")) and icon >= b["safeTop"] - TOL, f"{p} ({kind}), no keyboard. the app icon starts at or under the status bar: {icon} (inset {b.get('safeTop')})", "rest"))
    for fstep, ostep, who in pairs:
        o = _r(by, f"{p}-{ostep}")
        focus = str((by.get(f"{p}-{fstep}") or {}).get("result", ""))
        w = f"{p} ({kind}, {who})."
        vis, inset = o.get("vvH"), o.get("safeTop")
        drop = b["vvH"] - vis if _num(b.get("vvH")) and _num(vis) else None
        out.append((focus == "focused true" and drop is not None and drop >= MIN_DROP, f"{w} a web keyboard is up for it: {focus}; visualViewport {b.get('vvH')} -> {vis} (drop {drop}, needs >= {MIN_DROP})", "valid"))
        out.append((_same(o.get("fixedTop"), b.get("fixedTop")) and _same(o.get("vvTop"), 0), f"{w} the page has not moved: a fixed top:0 marker {b.get('fixedTop')} -> {o.get('fixedTop')}, visualViewport.offsetTop {o.get('vvTop')}", "page"))
        for name, t, e, h in (("field", "fldTop", "fldBottom", "fldHit"), ("button", "btnTop", "btnBottom", "btnHit")):
            whole = all(_num(v) for v in (o.get(t), o.get(e), vis, inset)) and o[t] >= inset - TOL and o[e] <= vis + TOL and o[e] > o[t]
            out.append((whole and o.get(h) is True, f"{w} ...the {name} is whole and uncovered between the inset {inset} and the keyboard at {vis}: {o.get(t)} to {o.get(e)}, reachable {o.get(h)}", name))
        scrim = _same(o.get("fadeTop"), 0) and _num(o.get("fadeH")) and _num(inset) and o["fadeH"] >= inset - TOL
        under = _num(o.get("scopeTop")) and _num(inset) and o["scopeTop"] >= inset - TOL
        out.append((under or (scrim and kind != "sheet"), f"{w} ...nothing is under the clock: what scrolls starts at {o.get('scopeTop')} (inset {inset}), the scrim at {o.get('fadeTop')}, {o.get('fadeH')} tall", "statusbar"))
        gap = vis - o["scopeBottom"] if _num(vis) and _num(o.get("scopeBottom")) else None
        out.append((gap is not None and -TOL <= gap <= GAP_MAX, f"{w} ...nothing stands between the screen and the keyboard: it ends at {o.get('scopeBottom')} of {vis} (gap {gap})", "nogap"))
        # A sheet's page stays as it is behind the scrim, its tab bar under the keyboard.
        if phone and kind != "sheet" and _num(b.get("tabH")) and b["tabH"] > 0:
            out.append((_num(o.get("tabH")) and o["tabH"] <= TOL, f"{w} ...the tab bar is not drawn: its height {b.get('tabH')} -> {o.get('tabH')}", "tabgone"))
        # Main has no marker: its title is judged where the screen is one that keeps it.
        if kind in ("login", "signup", "forgot", "reset", "new"):
            gone = _num(o.get("titleH")) and o["titleH"] <= TOL
            whole = all(_num(v) for v in (o.get("titleTop"), o.get("titleH"), inset, vis)) and o["titleTop"] >= inset - TOL and o["titleTop"] + o["titleH"] <= vis + TOL
            out.append((gone or whole, f"{w} ...the title is whole or gone, never cut: top {o.get('titleTop')}, height {o.get('titleH')}", "titlewhole"))
    for tag, r in (("after the close", a), ("idle", i)):
        w = f"{p} ({kind}), {tag}."
        out.append((r.get("active") is not None and not str(r.get("active")).startswith(("INPUT", "TEXTAREA")), f"{w} the field let go: active element {r.get('active')}", "closed"))
        for key, name, cid in (("innerH", "innerHeight", "innerH"), ("fixedBottom", "a fixed bottom:0 marker", "fixed"), ("scrollTop", "scrollTop", "scroll"), ("titleTop", "the title's top", "title"), ("fldTop", "the field's top", "fieldback")):
            out.append((_same(r.get(key), b.get(key)), f"{w} {name} is the one before: {b.get(key)} -> {r.get(key)}", cid))
        if b.get("tabBottom") is not None:
            out.append((_same(r.get("tabBottom"), b.get("tabBottom")), f"{w} the tab bar's bottom is the one before: {b.get('tabBottom')} -> {r.get('tabBottom')}", "tab"))
        out.append((r.get("kbOn") is False and r.get("scopeOn") is False, f"{w} the keyboard state is off: page {r.get('kbOn')}, scroller {r.get('scopeOn')}", "cleared"))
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


# Login at 390 x 844 (inset 47), shell 2. `fixed` False: main, where iOS puts the
# focused field in the middle of what is left (header of src/lib/field-keyboard.ts:
# drawn from signed-in-4-apple-login.png, run 50731290619, not read under a
# keyboard). True: the layout of field-keyboard.ts by its sums.
def _login_readings(fixed):
    before = {"innerH": 844, "screenH": 844, "vvH": 844, "scrollTop": 0, "scrollH": 844, "fixedTop": 0, "fixedBottom": 844, "titleTop": 146, "titleH": 37, "tabBottom": None, "tabH": None,
              "innerW": 390, "vvTop": 0, "safeTop": 47, "fldTop": 396, "fldBottom": 448, "fldHit": True, "btnTop": 606, "btnBottom": 660, "btnHit": True,
              "scopeTop": None, "scopeBottom": None, "scopeOn": False, "iconTop": 55, "fadeTop": None, "fadeH": None, "kbOn": False, "active": "BODY", "path": "/en/login"}
    if fixed:
        o = dict(before, vvH=441, titleTop=59, fldTop=153, fldBottom=205, btnTop=363, btnBottom=417, scopeTop=47, scopeBottom=441, scopeOn=True, kbOn=True, active="INPUT")
        o2 = dict(o, fldTop=243, fldBottom=295)
    else:
        o = dict(before, vvH=441, scrollTop=201, fixedTop=-201, titleTop=-55, fldTop=195, fldBottom=247, btnTop=405, btnBottom=459, vvTop=201, active="INPUT")
        o2 = dict(o, scrollTop=291, fixedTop=-291, vvTop=291, titleTop=-145, btnTop=315, btnBottom=369)
    return {
        "kbl-before": _row("kbl-before", before), "kbl-focus": {"step": "kbl-focus", "result": "focused true"}, "kbl-open": _row("kbl-open", o),
        "kbl-focus2": {"step": "kbl-focus2", "result": "focused true"}, "kbl-open2": _row("kbl-open2", o2),
        "kbl-after": _row("kbl-after", dict(before)), "kbl-after-idle": _row("kbl-after-idle", dict(before)),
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
    # THE OTHER TEXT FIELDS: main's login must fail, the fixed one pass, each planted reading fail its own check.
    ids = lambda by, kind="login": {i for ok, m, i in field_checks(by, "kbl", kind) if not ok}
    for want in ("page", "button", "statusbar", "nogap", "titlewhole"):
        if want not in ids(_login_readings(False)):
            fails.append(f"main's login under a keyboard must fail {want}; it failed {sorted(ids(_login_readings(False)))}")
    lg = _login_readings(True)
    if ids(lg):
        fails.append(f"the fixed login must pass every check: {[m for ok, m, i in field_checks(lg, 'kbl', 'login') if not ok]}")
    up2 = {
        "valid": _set(lg, "kbl-open", vvH=800),
        "page": _set(lg, "kbl-open", fixedTop=-12),
        "page-offset": _set(lg, "kbl-open2", vvTop=12),
        "field": _set(lg, "kbl-open2", fldTop=430, fldBottom=482),
        "field-covered": _set(lg, "kbl-open2", fldHit=False),
        "button": _set(lg, "kbl-open", btnTop=405, btnBottom=459),
        "button-covered": _set(lg, "kbl-open", btnHit=False),
        "statusbar": _set(lg, "kbl-open", scopeTop=0),
        "nogap": _set(lg, "kbl-open", scopeBottom=381),
        "titlewhole": _set(lg, "kbl-open", titleTop=30),
        "tabgone": _set(_set(lg, "kbl-before", tabH=68, tabBottom=798), "kbl-open", tabH=68),
        "closed": _set(lg, "kbl-after", active="INPUT"),
        "innerH": _set(lg, "kbl-after-idle", innerH=818),
        "fixed": _set(lg, "kbl-after", fixedBottom=818),
        "scroll": _set(lg, "kbl-after", scrollTop=61),
        "title": _set(lg, "kbl-after", titleTop=86),
        "fieldback": _set(lg, "kbl-after", fldTop=335),
        "tab": _set(_set(lg, "kbl-before", tabBottom=798), "kbl-after", tabBottom=772),
        "cleared": _set(lg, "kbl-after", kbOn=True),
        "rest": _set(lg, "kbl-before", iconTop=40),
        "rest-none": _set(lg, "kbl-before", iconTop=None),
    }
    for case, by in up2.items():
        if case.split("-")[0] not in ids(by):
            fails.append(f"planted {case} (login): check {case.split('-')[0]} did not fail (failed {sorted(ids(by))})")
    if not ids({}):
        fails.append("a field cycle with no readings must fail")
    for kind in FIELD_KINDS:
        st = steps(kind, "kbx")
        got = [x["name"] for x in st]
        if got[0] != "kbx-pick" or got[-1] != "kbx-clean" or not all(n in got for n in names("kbx")) or ("kbx-open2" in got) != (kind in TWO_FIELDS):
            fails.append(f"steps({kind}) order is {got}")
        if any(".value" in x["js"] or "click(" in x["js"] or "submit()" in x["js"] or "dispatchEvent" in x["js"] for x in st):
            fails.append(f"steps({kind}) types, clicks or sends")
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
    n = len(planted) + 4 + len(up) + 5 + len(up2) + 2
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


def judge_fields(path):
    cases = json.load(open(path, encoding="utf-8"))
    print(json.dumps({c: [[bool(ok), msg, cid] for ok, msg, cid in field_checks(v["by"], "kb", v["kind"])] for c, v in cases.items()}, ensure_ascii=False))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if sys.argv[1:2] == ["--self-test"]:
        self_test()
    elif sys.argv[1:] == ["--read-js"]:
        print(READ)
    elif sys.argv[1:] == ["--field-js"]:
        print(json.dumps({k: {"pick": pick_js(k), "focus": focus_js(1), "focus2": focus_js(2) if k in TWO_FIELDS else None} for k in FIELD_KINDS}))
    elif sys.argv[1:2] == ["--judge-fields"] and len(sys.argv) == 3:
        judge_fields(sys.argv[2])
    elif sys.argv[1:2] == ["--judge"] and len(sys.argv) == 3:
        judge(sys.argv[2])
    elif sys.argv[1:2] == ["--insert"] and len(sys.argv) == 6 and sys.argv[4] == "--after":
        insert(sys.argv[2], sys.argv[3], sys.argv[5])
    elif sys.argv[1:2] == ["--insert"] and len(sys.argv) == 8 and sys.argv[4] == "--after" and sys.argv[6] == "--prefix":
        insert(sys.argv[2], sys.argv[3], sys.argv[5], sys.argv[7])
    else:
        sys.exit(__doc__)
