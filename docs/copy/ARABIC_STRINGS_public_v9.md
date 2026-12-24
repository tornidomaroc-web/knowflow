# Arabic copy, public pages v9: the minimum age (one line)

**APPROVED by the owner 2026-12-24** (07:16), both languages. One new key, `legal.minimumAge`, drawn once on `/terms` under "Use of Service" and once on `/privacy` under "Information We Collect", on the web and in the app alike. The Arabic was written into `ar.ts` and into this file by script from the approved code points; no Arabic was typed. The rest of both pages has no Arabic, so on `/ar/terms` and `/ar/privacy` this is the one Arabic paragraph.

The Arabic is 98 code points; the md5 of its "U+XXXX" list is `46ce53b8cd2b5e3527898aeb2d3e399c`. `scripts/verify-minimum-age.mjs` holds both languages and both pages to the approved text.

English (`src/lib/i18n/locales/en.ts`):

- `legal.minimumAge`: KnowFlow is for students aged 13 and over. If you are under 18, use it with the permission of your parent or guardian.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `legal.minimumAge` | KnowFlow مخصص للطلاب الذين أتموا 13 سنة فأكثر. إن كان عمرك أقل من 18 سنة، فاستخدمه بإذن وليّ أمرك. | (new key) |
