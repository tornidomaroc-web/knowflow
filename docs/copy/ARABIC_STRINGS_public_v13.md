# Arabic copy, public v13: the security check on sign-up

**APPROVED by the owner 2026-12-29 10:38**, with the `/privacy` line below. Three new keys; no approved string changes. None names a plan or says "free".

Where: the sign-up page, for an email account only (`src/components/auth/HumanCheck.tsx`). `auth.errors.check` when the account was refused because the check did not pass; `auth.errors.checkBlocked` when it was refused and Cloudflare's script never loaded; `auth.checkBox` above Cloudflare's own box, on the rare sign-up that needs a tick.

md5 of each line's UTF-8 bytes:

- `auth.errors.check`: English `25f8dcc996ec77ae4dbfa555cafe4a04`, Arabic `65e42f0de3d9ce7788a70b20cc89be32`
- `auth.errors.checkBlocked`: English `391d5bae8bd9355840e7fa50c5198c14`, Arabic `3c86f545ee9ca792045d6c9409377d0d`
- `auth.checkBox`: English `b80e0b22104573e7b5fb72a04ef10b3a`, Arabic `7e80bf25f1347d4f7ba5cd72a2a3d911`

The lines were copied by script from the approved report; no Arabic was typed. `scripts/verify-arabic-copy.mjs` asserts the rows and the English bullets, `scripts/verify-signup-check.mjs` the seven md5s.

English (`src/lib/i18n/locales/en.ts`):

- `auth.errors.check`: The security check did not finish. Try again.
- `auth.errors.checkBlocked`: The security check could not load. Try another network.
- `auth.checkBox`: Tick the box to continue.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `auth.errors.check` | لم يكتمل فحص الأمان. حاول مرة أخرى. | (new key) |
| `auth.errors.checkBlocked` | تعذّر تحميل فحص الأمان. جرّب شبكة أخرى. | (new key) |
| `auth.checkBox` | ضع علامة في المربع للمتابعة. | (new key) |

Not a dictionary key: `/privacy` (English only), a new line after Vercel, md5 `d376b7b04275193d047991d59b4ef79a` (text without markup); "Turnstile privacy addendum" links to https://www.cloudflare.com/turnstile-privacy-policy/:

> Cloudflare checks that a person, not a program, is creating an account with an email address. It receives your IP address and technical details of your browser, and also uses them to improve this check (Turnstile privacy addendum). KnowFlow does not send it your name or your email address.

**APPROVED by the owner 2026-12-29 12:15**, also not a dictionary key: on `/privacy` (English only), the last sentence of the paragraph above the list of companies, which the Cloudflare line would otherwise contradict. md5 `e408a4c437eb26c339cba1188bf533da` (the whole sentence):

> We require each of them to protect your data to the standard this policy describes and to use it only to provide their service to us, except where an item below says otherwise.

It replaces "We require each of them to protect your data to the standard this policy describes and to use it only to provide their service to us."
