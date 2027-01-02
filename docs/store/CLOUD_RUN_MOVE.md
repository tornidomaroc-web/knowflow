# Moving tryknowflow.com from Vercel to Google Cloud Run

Written 2027-01-02. Nothing here has been done yet: no Google account exists, nothing is deployed, no DNS record has changed. The code runs on both hosts, so Vercel keeps working until the day of the switch and after it.

**Why.** The Vercel Pro trial (planned for 2027-01-04, no card) ends after 14 days, or earlier at 16 CPU-hours. Google gives a new customer 300 USD of credit for 90 days, and that account cannot be charged:

> "You will not be billed for any Google Cloud usage during your Free Trial." ([free-cloud-features](https://docs.cloud.google.com/free/docs/free-cloud-features))
>
> "your Free Trial billing account auto-closes if you spend the $300 credit or 90 days pass from signup, and you won't be charged unless you manually upgrade to a paid account." ([signup FAQs](https://cloud.google.com/signup-faqs))

Three things to know before starting:

1. **Google asks for a card.** It may hold 0 to 1 USD on it and give it back within days. That is a check, not a charge.
2. **Never press "Activate", "Activate full account" or "Upgrade".** Google uses all three names for the same button, in banners and emails. That button, and only that one, makes the account chargeable. ("Enable" on a service is fine.)
3. **On day 90 Google stops the site, whatever credit is left.** Signing up on 2027-01-05 makes that day **2027-04-05**. The next home must be chosen by 2027-03-01 and serving by 2027-03-27.

## The settings, and why

| Setting | Value | Why |
|---|---|---|
| Region | London, `europe-west2` | Our database is in Dublin. Measured to Dublin: London 11 to 12.5 ms, Belgium 19 to 20, Netherlands 20, Frankfurt 23 (RIPE Atlas, 2020 to 2022). Belgium would save 0.35 USD a day and make each database step about 60% slower. Both fit in the credit. Google has no region in Ireland. |
| Billing | instance-based (`--no-cpu-throttling`), 1 always on | The app finishes some work after it has answered: purchases, usage records. Under the cheaper request billing Google takes the processor away at that moment. No free setting avoids this. |
| Size | 1 CPU, 2 GiB, 40 requests at once, at most 3 copies | The memory Vercel gives us today; a batch of camera photos needs it. |
| Time limit | 330 s | The camera read plans for 300 s and must be able to say itself that it failed. |
| Request size | 4.5 MB | The limit Vercel has, kept by the image (`scripts/cloud-run/body-limit.cjs`). |
| Cloud CDN, Cloud Armor, spend caps | off, and to stay off | A CDN could show the web's login page inside the app. A spend cap stops the site. |

## What it uses

| | USD a day | 90 days |
|---|---|---|
| The server, 1 always on | 2.28 | 205 |
| The load balancer (fixed address, certificate, www) | 0.60 | 54 |
| Traffic, images, secrets | about 0.02 | 2 |
| **Total** | **2.90** | **261 of 300** |

At this rate the credit would last 103 days, so the 90 days end first. Above **3.33 USD a day** the credit ends before day 90: a second copy running all day adds 2.28. The alerts write at 25, 50, 75 and 90% of the credit, and at 50 and 100% of 100 USD in a month. They only send mail.

## Your actions, in order: 24

### A. Google (Tuesday 2027-01-05, about 40 minutes): 8

1. Open [cloud.google.com/free](https://cloud.google.com/free) and sign up as an individual. Only a person who never paid for Google Cloud, Maps or Firebase gets the credit.
2. Open [shell.cloud.google.com](https://shell.cloud.google.com) and have Vercel's page open beside it: project `knowflow`, Settings, Environment Variables, Production.
3. Paste this one block:

   ```bash
   git clone --depth 1 https://github.com/tornidomaroc-web/knowflow && bash knowflow/scripts/cloud-run/setup.sh
   ```

   It makes the project by itself, then asks for 19 values by name (list below). Paste each and press Enter. If it stops, run `bash knowflow/scripts/cloud-run/setup.sh` again: it goes on from where it was.
4. In GitHub (repository Settings, Secrets and variables, Actions, **Variables**) add `GCP_PROJECT_ID`, as printed.
5. Add `GCP_PROJECT_NUMBER`, as printed.
6. In Supabase (Authentication, URL Configuration, Redirect URLs) add the printed temporary address followed by `/api/auth/callback`. The exact address only, never `*.run.app`: anyone can own one of those.
7. In GitHub, Actions, **cloud-run-deploy**, Run workflow, stage **temporary**. About 6 minutes.
8. Open the temporary address on the phone and try: Google sign-in, one question, one photo. Do not create an account with email and do not buy there: both are tied to the real address. **It is the real database.**

### B. The names (from Wednesday 2027-01-06): 6

Vercel holds the DNS records, and nobody says what happens to them when its trial ends. So they move first, with the site still on Vercel.

9. In Name.com, without changing the nameservers yet, enter every record Vercel shows except CAA (Domains, `tryknowflow.com`, DNS Records). Compare with the list below.
10. Enter the record the setup printed (`CNAME _acme-challenge_…`) in Name.com **and** in Vercel. It proves the domain to Google. Keep it for ever.
11. Ten minutes later run the setup once more. Now it asks Google for the certificate, which takes up to an hour.
12. In Name.com set the nameservers back to Name.com's own. Students notice nothing: both places answer the same.
13. Wait 48 hours. Any DNS change in that time must be made in both places.
14. Send a mail to the support address and ask for a password reset mail. Both must arrive.

### C. The switch (Monday 2027-01-11, a quiet hour): 7

15. Merge the `/privacy` lines about Google and Vercel (their own pull request, after you approve the words).
16. Run **cloud-run-deploy** again, stage **production**. Sign-in now returns to tryknowflow.com. It announces nothing yet, because the domain is still on Vercel.
17. In Cloud Shell run the setup once more. Its last line must be `READY TO SWITCH  yes`. If not, stop here.
18. In Name.com change the two A records (`tryknowflow.com` and `www`) to the printed address, TTL 300.
19. After 30 minutes, in the app and on the web: sign in, ask, take a photo, open Settings.
20. Run **cloud-run-deploy** once more, stage **production**. Now it announces the deployment and starts the signed-in run, which must be green.
21. In Supabase delete the address of step 6.

### D. The day after: 3

22. In Vercel, project Settings, Git, **Disconnect**. Otherwise each merge still announces a Vercel deployment that no student sees. The last Vercel copy keeps running.
23. In Paddle (Notifications) and App Store Connect, look that deliveries after the switch say success. Nothing is changed there.
24. In Google Cloud, Billing, read the days left and the use per day, and compare with the table above.

**From then on a merge does not reach students by itself.** After each merge, run **cloud-run-deploy**, stage **production**. The other stage is refused once the domain is here.

## The values the setup asks for (names only)

Vercel cannot show a value marked Sensitive. Such a one is taken from its own source, or made new there.

- **Not secret, 10:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_PADDLE_ENV`, `NEXT_PUBLIC_SIGNUP_CHECK`, `PADDLE_ENV` (Enter for those three if Vercel has none), `PADDLE_PRO_PRICE_ID`, `APPLE_SIWA_TEAM_ID`, `APPLE_SIWA_KEY_ID`
- **Secret, 9:** `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `INGESTION_SERVICE_URL`, `INGESTION_TOKEN`, `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `TURNSTILE_SECRET_KEY`, `APPLE_SIWA_PRIVATE_KEY`, `APPLE_IAP_SANDBOX_USER_IDS`

They are kept in Google Secret Manager. None is stored in GitHub. To change a secret: Secret Manager, the name, New version; then deploy. The first six of the not-secret ones are written into the pages, so they too need a deploy.

## Addresses allowed elsewhere

- **Supabase:** one added (step 6), one deleted (step 21). The Site URL stays.
- **Turnstile:** none. `tryknowflow.com` is allowed already, and no sign-up is tried on the temporary address.
- **Google and Apple sign-in, Paddle, App Store notifications, universal links:** none. All point at `tryknowflow.com` or at Supabase.

## The DNS records at Name.com: 13

Read from public DNS on 2027-01-02. Public DNS cannot show a name nobody asks for, so **Vercel's page decides** if it has more.

| Name | Records |
|---|---|
| `tryknowflow.com` | A 1 (Vercel's Domains page gives the value), MX 2 (improvmx), TXT 2 (brevo-code, SPF) |
| `www` | A 1, the same value |
| `_dmarc` | TXT 1 |
| `resend._domainkey` | TXT 1 |
| `brevo1._domainkey`, `brevo2._domainkey` | CNAME 2 |
| `send` | MX 1, TXT 1 |
| `_acme-challenge_…` | CNAME 1 (new, from the setup) |

Vercel also shows 3 CAA records. Leave them out: Name.com is reported not to hold that kind, and with none any authority, Google's included, may make the certificate. The domain itself must be renewed by **2027-04-12**.

## Going back

- **A bad deploy.** The copy that fails its test never gets a visitor. If a fault shows later, the run's summary holds one command that returns the visitors to the copy before it. It takes seconds. Then mark the bad deployment inactive with the command below; its number is in the same summary.
- **The switch went wrong.** In Name.com put Vercel's value back in the two A records. Most students are back within 5 to 10 minutes. This works as long as Vercel serves: until the trial's end (2027-01-18 at the latest), and after that only if the Hobby quota is not used up. If Git was disconnected, connect it again. Then mark the Google deployment inactive, or the monitor reads the wrong commit:

  ```bash
  gh api repos/tornidomaroc-web/knowflow/deployments/DEPLOYMENT_ID/statuses -f state=inactive
  ```

## What stays different from Vercel

- Google may stop a copy at any time with 10 seconds' notice, and does so at each deploy. Work after an answer is finished if it needs less. An answer whose student has already left, and which needs longer, can be lost. So deploy in quiet hours.
- The database limits sign-in refreshes per server address (150 in 5 minutes by default), and we will have fewer addresses. Watch the Supabase auth log for 429 in the first days; the limit can be raised there.
- Google's trial has no support and no uptime promise, and Google may end it at any time.
- The temporary address stays open, because each deploy is tested there. It is kept out of search engines, and sign-in from it goes to the real site.
