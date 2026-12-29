/**
 * "Did you mean gmail.com?" for a mistyped mail domain on the sign-up form.
 * A suggestion only: nothing waits for it and nothing is refused.
 *
 * A domain is a near miss when its name is one slip (a letter missing, added,
 * wrong, or two swapped) from a provider's and its ending is `com` or a
 * mistyped `com`. Real domains that sit one letter away are never touched, nor
 * is a real ending such as hotmail.fr or outlook.sa.
 */
const NAMES = ['gmail', 'hotmail', 'outlook', 'yahoo', 'icloud'];
const ENDINGS = new Set(['com', 'co', 'cm', 'om', 'con', 'cpm', 'cim', 'vom', 'xom', 'cmo', 'ocm', 'comm', 'coom', 'ccom']);
const REAL = new Set(['mail', 'email', 'ymail', 'cloud', 'gail']);

/** Whether `a` becomes `b` with one slip at most. */
function oneSlip(a: string, b: string): boolean {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i);
  const y = b.slice(i);
  return (
    x === y ||
    x.slice(1) === y ||
    x === y.slice(1) ||
    x.slice(1) === y.slice(1) ||
    (x.length > 1 && x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
  );
}

/** The domain the student probably meant, or null. */
export function suggestedDomain(email: string): string | null {
  const at = email.lastIndexOf('@');
  const domain = email.slice(at + 1).trim().toLowerCase();
  if (at < 1 || !domain) return null;
  const dot = domain.indexOf('.');
  const name = dot < 0 ? domain : domain.slice(0, dot);
  if (REAL.has(name)) return null;
  if (dot >= 0 && !ENDINGS.has(domain.slice(dot + 1))) return null;
  const meant = NAMES.find((n) => (dot < 0 ? n === name : oneSlip(name, n)));
  if (!meant || domain === `${meant}.com`) return null;
  return `${meant}.com`;
}

/** The same address at the suggested domain. */
export function withDomain(email: string, domain: string): string {
  return email.slice(0, email.lastIndexOf('@') + 1) + domain;
}
