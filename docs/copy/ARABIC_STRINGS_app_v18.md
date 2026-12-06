# Arabic copy, app v18: delete a subject (big item 6b, PR 2)

**APPROVED by the owner 2026-12-05** (the build prompt of item 6b PR 2; file `subject_delete_strings_approved.json`, sha256 `a84dc6fa...2b58e`). Eight new keys of `dashboard.subjectSettings`: the sheet's "Delete subject" button, and the confirm view that replaces the form in the same sheet (its title, the warning, the line on what is kept, the two buttons, the deleting state and the failed line). Written into `ar.ts`, `en.ts` and this file by script from that file; no Arabic was typed. All 8 are new, so the "Old Arabic" column says "(new key)"; `scripts/verify-arabic-copy.mjs` asserts every row.

Where they show: the subject settings sheet (the subject page header's tile).

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.subjectSettings.deleteOpen`: Delete subject
- `dashboard.subjectSettings.deleteTitle`: Delete this subject?
- `dashboard.subjectSettings.deleteWarning`: The subject and everything in it are deleted permanently: its materials and their files, summaries and quizzes, and its Ask conversations. Nothing can be restored.
- `dashboard.subjectSettings.deleteKept`: Your streak stays as it is. Deleting does not give back what you used of today's or this month's limits.
- `dashboard.subjectSettings.deleteConfirm`: Delete permanently
- `dashboard.subjectSettings.deleteKeep`: Keep subject
- `dashboard.subjectSettings.deleting`: Deleting...
- `dashboard.subjectSettings.deleteFailed`: The subject was not deleted. You can try again.

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.subjectSettings.deleteOpen` | حذف المادة | (new key) |
| `dashboard.subjectSettings.deleteTitle` | هل تحذف هذه المادة؟ | (new key) |
| `dashboard.subjectSettings.deleteWarning` | ستُحذف المادة وكل ما فيها نهائيًا: ملفاتها وملخّصاتها واختباراتها، ومحادثاتها في صفحة اسأل. لا يمكن استرجاع أي شيء. | (new key) |
| `dashboard.subjectSettings.deleteKept` | تبقى سلسلتك كما هي، ولا يُعاد إليك ما استعملته من حدود اليوم أو هذا الشهر. | (new key) |
| `dashboard.subjectSettings.deleteConfirm` | احذف نهائيًا | (new key) |
| `dashboard.subjectSettings.deleteKeep` | أبقِ المادة | (new key) |
| `dashboard.subjectSettings.deleting` | نحذفها الآن… | (new key) |
| `dashboard.subjectSettings.deleteFailed` | لم تُحذف المادة. جرّب مرة أخرى. | (new key) |
