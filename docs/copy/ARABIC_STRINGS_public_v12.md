# Arabic copy, public v12: sign-up with confirm-email on and off

**PROPOSED 2026-12-29, awaiting the owner's review. No merge before approval.** Two new keys, five shortened ones. Every sentence is true with Supabase's "Confirm email" ON and OFF, so the setting can be changed with no deploy (`scripts/verify-signup-confirm.mjs` measures both). `scripts/verify-arabic-copy.mjs` asserts the rows and the English bullets.

Where: sign-up (the two new keys and the line at the foot of the form), sign-in after a dead confirmation link or with an address never confirmed, and the notice on the dashboard once Google or Apple took over an account whose address was never confirmed.

English (`src/lib/i18n/locales/en.ts`):

- `auth.signupRepeatPassword`: Signed up before? Your old password stays the same.
- `auth.emailHint`: Did you mean {domain}?
- `auth.noticeLinkExpired`: This link no longer works. Sign in, or sign up again.
- `auth.errors.emailNotConfirmed`: This email is not confirmed yet. Sign up again.
- `auth.errors.accountExists`: This email already has an account.
- `dashboard.passwordReplaced.title`: We turned off the old password
- `dashboard.passwordReplaced.body`: This email was never confirmed. Your files are still here.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `auth.signupRepeatPassword` | سجّلت من قبل؟ كلمة مرورك القديمة لا تتغير. | إن سجّلت مرة أخرى ببريد استعملته من قبل، يصلك رابط تأكيد جديد، وتبقى كلمة المرور الأولى كما هي. |
| `auth.emailHint` | هل تقصد {domain}؟ | (new key, carries {domain}) |
| `auth.noticeLinkExpired` | هذا الرابط لم يعد يعمل. سجّل الدخول، أو أنشئ حسابًا من جديد. | هذا الرابط استُعمل من قبل أو انتهت صلاحيته. إن كنت فتحته من قبل، فبريدك مؤكد: سجّل الدخول بكلمة مرورك. وإن لم تفتحه، فسجّل من جديد بالبريد نفسه لتصلك رسالة جديدة. |
| `auth.errors.emailNotConfirmed` | لم يؤكَّد هذا البريد بعد. سجّل من جديد. | لم تؤكد بريدك بعد. افتح رابط التأكيد ثم ادخل. |
| `auth.errors.accountExists` | لهذا البريد حساب. | (new key) |
| `dashboard.passwordReplaced.title` | أوقفنا كلمة المرور القديمة | أصبحت تدخل الآن عبر Google |
| `dashboard.passwordReplaced.body` | لم يؤكَّد هذا البريد من قبل. ملفاتك كما هي. | لم تؤكد بريدك الإلكتروني من قبل، لذلك صار حسابك يُفتح عبر Google. كل ما حفظته موجود كما هو. كلمة المرور القديمة لم تعد تعمل، ويمكنك اختيار كلمة جديدة متى شئت. |

Not a dictionary key: `/privacy`, the Resend line, now ends "such as password resets." (it named the sign-up confirmation, which is not sent once the setting is off).
