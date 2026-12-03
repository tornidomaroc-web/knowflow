# Arabic copy, app v17: subject settings (big item 6, PR 2)

**APPROVED by the owner 2026-12-03 18:27 Africa/Casablanca** (the build prompt of subject settings PR 2; file `subject_settings_strings_approved.json`, sha256 `cb9d23cb...1a658`). Twenty-two keys of the new `dashboard.subjectSettings`: the header control's name, the sheet's title, the name field (label, hint, the empty-name sentence), the icon group's label, Save, its saving state, Cancel, the failed line, and the twelve icon names (the book, which is no icon chosen, then the eleven keys of `src/lib/subject-icons.ts` in their order). Written into `ar.ts`, `en.ts` and this file by script from that file; no Arabic was typed. All 22 are new, so the "Old Arabic" column says "(new key)"; `scripts/verify-arabic-copy.mjs` asserts every row.

Where they show: the subject page header's settings tile (its name is `open`), the subject settings sheet, and the new-subject form (`nameEmpty`, for a name that is blank once trimmed).

English (`src/lib/i18n/locales/en.ts`):

- `dashboard.subjectSettings.open`: Subject settings
- `dashboard.subjectSettings.title`: Subject settings
- `dashboard.subjectSettings.nameLabel`: Subject name
- `dashboard.subjectSettings.nameHint`: Up to 60 characters.
- `dashboard.subjectSettings.nameEmpty`: Enter a name for the subject.
- `dashboard.subjectSettings.iconLabel`: Icon
- `dashboard.subjectSettings.save`: Save
- `dashboard.subjectSettings.saving`: Saving...
- `dashboard.subjectSettings.cancel`: Cancel
- `dashboard.subjectSettings.failed`: Your changes were not saved. Try again.
- `dashboard.subjectSettings.icons.book`: Book
- `dashboard.subjectSettings.icons.science`: Life and earth sciences
- `dashboard.subjectSettings.icons.maths`: Mathematics
- `dashboard.subjectSettings.icons.physics`: Physics
- `dashboard.subjectSettings.icons.chemistry`: Chemistry
- `dashboard.subjectSettings.icons.languages`: Languages
- `dashboard.subjectSettings.icons.literature`: Literature
- `dashboard.subjectSettings.icons.social`: History and geography
- `dashboard.subjectSettings.icons.islamic`: Islamic education
- `dashboard.subjectSettings.icons.philosophy`: Philosophy
- `dashboard.subjectSettings.icons.economics`: Economics
- `dashboard.subjectSettings.icons.computing`: Computing

| Key | New Arabic | Old Arabic |
|---|---|---|
| `dashboard.subjectSettings.open` | إعدادات المادة | (new key) |
| `dashboard.subjectSettings.title` | إعدادات المادة | (new key) |
| `dashboard.subjectSettings.nameLabel` | اسم المادة | (new key) |
| `dashboard.subjectSettings.nameHint` | حتى 60 حرفًا. | (new key) |
| `dashboard.subjectSettings.nameEmpty` | اكتب اسمًا للمادة. | (new key) |
| `dashboard.subjectSettings.iconLabel` | الأيقونة | (new key) |
| `dashboard.subjectSettings.save` | احفظ | (new key) |
| `dashboard.subjectSettings.saving` | جارٍ الحفظ... | (new key) |
| `dashboard.subjectSettings.cancel` | إلغاء | (new key) |
| `dashboard.subjectSettings.failed` | لم تُحفظ التغييرات. حاول مجددًا. | (new key) |
| `dashboard.subjectSettings.icons.book` | كتاب | (new key) |
| `dashboard.subjectSettings.icons.science` | علوم الحياة والأرض | (new key) |
| `dashboard.subjectSettings.icons.maths` | الرياضيات | (new key) |
| `dashboard.subjectSettings.icons.physics` | الفيزياء | (new key) |
| `dashboard.subjectSettings.icons.chemistry` | الكيمياء | (new key) |
| `dashboard.subjectSettings.icons.languages` | اللغات | (new key) |
| `dashboard.subjectSettings.icons.literature` | الأدب | (new key) |
| `dashboard.subjectSettings.icons.social` | الاجتماعيات | (new key) |
| `dashboard.subjectSettings.icons.islamic` | التربية الإسلامية | (new key) |
| `dashboard.subjectSettings.icons.philosophy` | الفلسفة | (new key) |
| `dashboard.subjectSettings.icons.economics` | الاقتصاد | (new key) |
| `dashboard.subjectSettings.icons.computing` | المعلوميات | (new key) |
