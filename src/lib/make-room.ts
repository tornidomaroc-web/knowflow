/**
 * WHAT STANDS UNDER A CARD THAT HAS JUST APPEARED GOES TO ITS NEW PLACE; IT
 * DOES NOT JUMP THERE. The offer under a refused summary or quiz is 150 px and
 * more, in the flow, so the buttons and the files below it have to end lower.
 * The layout is final at once, as it was; for a third of a second each of them
 * is drawn from where the student last saw it (`--kf-room`, globals.css), and a
 * tap lands on what is drawn. Paint only: no layout moves.
 *
 * Called in a layout effect, before the frame that first shows `card`, whose
 * parent is the study block: its first child is the button, and the rest came
 * with the refusal. With reduced motion, or with the block above the window's
 * top (the browser then keeps the page still by itself), it does nothing.
 * Returns the clean-up.
 */
export function makeRoom(card: HTMLElement): (() => void) | undefined {
  const block = card.parentElement;
  const root = card.closest('main');
  if (!block || !root || !matchMedia('(prefers-reduced-motion: no-preference)').matches || block.getBoundingClientRect().top < 0) return;

  const below: HTMLElement[] = [];
  for (let at: Element = block; at !== root && at.parentElement; at = at.parentElement) {
    for (let next = at.nextElementSibling; next; next = next.nextElementSibling) below.push(next as HTMLElement);
  }
  const tops = () => below.map((e) => e.getBoundingClientRect().top);
  const now = tops();
  // Where they were: read once more without what has come. The page keeps its height meanwhile, or a student at its
  // end would be scrolled up.
  const came = Array.from(block.children).slice(1) as HTMLElement[];
  const height = root.style.minHeight;
  root.style.minHeight = `${root.offsetHeight}px`;
  came.forEach((e) => { e.style.display = 'none'; });
  const was = tops();
  came.forEach((e) => { e.style.display = ''; });
  root.style.minHeight = height;

  const rest = (e: HTMLElement) => { e.removeAttribute('data-kf-room'); e.style.removeProperty('--kf-room'); };
  const moved = below.filter((e, i) => {
    if (Math.abs(was[i] - now[i]) < 0.5) return false;
    e.style.setProperty('--kf-room', `${was[i] - now[i]}px`);
    e.setAttribute('data-kf-room', '');
    return true;
  });
  const done = (ev: AnimationEvent) => { if (ev.animationName === 'kf-room') rest(ev.target as HTMLElement); };
  root.addEventListener('animationend', done);
  root.addEventListener('animationcancel', done);
  return () => {
    root.removeEventListener('animationend', done);
    root.removeEventListener('animationcancel', done);
    moved.forEach(rest);
  };
}
