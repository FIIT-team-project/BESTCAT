# Show import

Before a show, the organizer sends an `.xlsx` spreadsheet with the entered cats and the judge
assigned to each cat in every table judging session (the **cat list**), and the exhibitor list
downloaded from the show registration page (a `.csv` with cat names and owners). The admin imports
them on the show's edit page in the admin dashboard (**Import cats and judging schedule**, below
the show fields; the show has to be saved first).

The admin field, endpoint, and spreadsheet processing live in `src/features/show-import/`.
The Shows collection registers the admin field and endpoint.

## What is imported

| Data                                                  | From                           | Status                                              |
| ----------------------------------------------------- | ------------------------------ | --------------------------------------------------- |
| Cats: catalog number, show class, WCF group, category | cat list                       | imported                                            |
| Cats: breed, colour, sex                              | exhibitor lists, else cat list | imported; differences warned                        |
| Cat names                                             | exhibitor lists, else cat list | imported, matched by catalog number                 |
| Owners (users), linked to their cats                  | exhibitor lists, else cat list | imported by email, missing users created            |
| Owner phone numbers (for SMS)                         | exhibitor lists                | only if not damaged (see below)                     |
| Judging events and queues per session and judge       | cat list                       | imported                                            |
| Session dates                                         | show start and end date        | prefilled                                           |
| Judges per session                                    | cat list (letters or names)    | names matched to users by name, else chosen by hand |
| Judge and steward accounts (with email)               | judges sheet in the cat list   | not provided yet: create users by hand              |
| Birthday, WCF ID                                      | (catalog PDF only)             | not imported: no importable file has them           |
| Microchip, age                                        | exhibitor lists                | not imported: the database has no field for them    |

**Which file wins.** The exhibitor lists come straight from the registration system, while the
cat list is put together by hand. So for everything both files contain (name, owner, breed,
colour, sex) the exhibitor lists win, and each difference is listed as a warning. The cat list is
the only source of the judging schedule (which judge sees a cat in which session), the show class,
the WCF group and the category.

The organizer's `judges.xlsx` holds the results of a past show (one judge per cat, judgement,
title), not the judging schedule, so it is not imported; it may serve the result export later.

## Flow

1. **Check files** uploads the cat list (and the exhibitor list, as `exhibitors`) to
   `POST /api/shows/:id/import` with `mode: 'preview'`. The server maps them to plain data
   (`src/features/show-import/spreadsheet/map-rows.ts`, `exhibitors.ts`) and returns the number of
   cats per session and judge code, errors and warnings. Nothing is saved.
2. The admin chooses a user for each judge code (A, B, …), optionally a steward, and a date for
   each session. What the file already tells is filled in automatically:
   - judges and their stewards listed in the judges sheet are preselected: the user with that
     email, or **New user** when there is none yet,
   - sessions named after a day (`Sobota 1`, `Nedeľa 2`) get the date of that day between the
     show's start and end date,
   - otherwise, picking the date of one such session fills in the others (`Sobota 2` the same day,
     `Nedeľa 1` the next Sunday). A date on another weekday than the session's name is flagged.
3. **Import** first opens a confirmation with the file name, the number of cats, events and queue
   entries, the events it replaces, and every new user who will be emailed. Nothing is written until
   the admin confirms, so a wrong file cannot send emails by a single click.
4. After confirming, the import sends the file again with `mode: 'import'` and these choices.
   The server creates:
   - users for judges and stewards from the judges sheet and for cat owners that do not exist yet,
   - one `cats` document per row, linked to its owner when the row has an owner email,
   - one `events` document (`event_type: 'table'`) per session and judge code, named e.g.
     `Sobota 1 – Judge A`,
   - one `cat-event-entries` document per cat and session, with `queue_number` in catalog number
     order and status `registered`.

Importing again replaces the show's table judging events, their entries and their cats. This is
refused once any entry of the show has moved past `registered`. The new data is written before the
old data is deleted, and a failed import removes what it created, so the show stays as it was.
Ring and BIS events are not touched.

Users are matched by email. Existing users keep their data; only a missing phone number is filled
in, because calling a cat sends an SMS to its owner. New users get a random password, and after the
import succeeds each of them receives the password reset email with a link to set their own
password (the same email users created in the dashboard get). Without `SMTP_HOST` the emails are
only written to the server log. A failed email is logged and does not undo the import.

## Spreadsheet format

The sheet named `Kompletný Zoznam` is read, or else the first sheet with a header row containing
`No` and `Breed`. Other sheets (summaries, per-judge lists) are ignored. Columns are matched by
header (case, diacritics and dots do not matter), so their order does not matter.

| Column                                                | Required  | Stored as             | Example         |
| ----------------------------------------------------- | --------- | --------------------- | --------------- |
| `No`                                                  | yes       | `cats.catalog_number` | `12`            |
| `Breed`                                               | yes       | `cats.breed`          | `SFL`           |
| `Colour` / `Color`                                    | yes       | `cats.color`          | `f 02 21 62 71` |
| `Sex`                                                 | yes       | `cats.sex`            | `Female (Spay)` |
| `Show Class`                                          | yes       | `cats.show_class`     | `P.H. - WC`     |
| `Kategória` / `Category`                              | yes       | `cats.category`       | `1`             |
| `WCF Skupina` / `WCF Group`                           | see below | `cats.wcf_group`      | `Adult Honour`  |
| `Name`                                                | no        | `cats.name`           |                 |
| `Birthday` (`YYYY-MM-DD`, `DD-MM-YYYY`, `DD.MM.YYYY`) | no        | `cats.birthday`       |                 |
| `WCF ID`                                              | no        | `cats.wcf_id`         |                 |
| `Owner email`                                         | no        | `cats.owner` (user)   | `jana@mail.sk`  |
| `Owner` / `Owner name`                                | no        | new owner's name      | `Jana Nováková` |
| `Owner phone`                                         | no        | owner's phone number  | `0900 123 456`  |
| any other header, e.g. `Sobota 1`                     | –         | one session           | `A`             |

- **WCF group:** the `WCF Skupina` column, or the tick columns (`Adult`, `Adult Honour`, …,
  `Out of competition`). Any non-empty cell except `0`, `-`, `no`, `nie`, `false` counts as a tick,
  so `✓` and `X` both work. If both are present and disagree, `WCF Skupina` wins with a warning.
- **Sessions:** every other column whose values are all short codes (1–3 letters or digits), or a
  column named after a day or a session (`Sobota 1`, `Session 2`) whose values are judges' names
  (`Cornelia Hungerecker`), is a judging session; its header becomes the event name. The same
  judge written with different case, diacritics or spaces counts once. An empty cell means the
  cat is not judged in that session. Other unknown columns are ignored with a warning.
- **Judges by name:** a judge written by name is preselected when exactly one user has that name
  (case and diacritics do not matter); the event is named e.g. `Sobota 1 – Cornelia Hungerecker`.
  The judges sheet can then use the name in its `Code` column to add the email.
- **Show class:** must be exactly one of the `cats.show_class` options (e.g. `CACIB`, `PH_ADULT`).
  Unknown classes are reported when the file is checked.
- **Owner:** linked only when `Owner email` is filled in; a name or phone without an email gives a
  warning.

### Judges sheet (optional)

Any other sheet whose header row has `Code` and `Email` columns lists the judges:

| Column                     | Required | Example            |
| -------------------------- | -------- | ------------------ |
| `Code` / `Kód` / `Písmeno` | yes      | `A`                |
| `Email` / `E-mail`         | yes      | `judge@mail.sk`    |
| `Name` / `Meno`            | no       | `Anna Nováková`    |
| `Phone` / `Telefón`        | no       | `+421 900 123 456` |
| `Steward email`            | no       | `steward@mail.sk`  |
| `Steward` / `Steward name` | no       | `Peter Kráľ`       |
| `Steward phone`            | no       | `0900 123 456`     |

The steward of a judge is assigned to all of the judge's events. Judge codes without a row in this
sheet, and judges without a steward email, are chosen by hand.

## Exhibitor list (optional second file)

The exhibitor list from the registration page, as `.csv` (UTF-8 or Windows-1250, comma or
semicolon separated) or `.xlsx`, with a header row containing `No` and `Email`. The page exports
one list per show day; several lists can be uploaded together and are merged by catalog number (a
later list only fills in what an earlier one is missing; a different owner email is warned):

| Column                                    | Used for                                          |
| ----------------------------------------- | ------------------------------------------------- |
| `No`                                      | matching the cat in the cat list                  |
| `Cat Name`                                | `cats.name`                                       |
| `Owner Name (Last, First)` / `Owner Name` | the owner's name (`Novák, Ján` → `Ján Novák`)     |
| `Email`                                   | the owner (user)                                  |
| `Phone`                                   | the owner's phone number                          |
| `Breed`, `Color`, `Sex`                   | replace the cat list's values; differences warned |

The exhibitor lists' name, owner, breed, colour and sex replace the cat list's (see "Which file
wins" above). A sex that only leaves out the neuter status (`Female` for `Female (Spay)`) is not a
difference, so the neuter status from the cat list is kept.

The cat list stays the source of the judging schedule, so a cat that is only in the exhibitor
lists has no event to be entered in and is not imported (in the 2024 files these are mostly "Out
of competition" cats). Everything that does not match only gives warnings: cats missing from
either file, differing breed, colour or sex, rows without an email, and phone numbers that a
spreadsheet program has damaged (e.g. `-662455310`: a number like `+421-911…` saved as a number).
Damaged phone numbers are not imported.

## Errors and warnings

**Errors** stop the import, because the files cannot be imported correctly. They are listed in red
and the import button stays hidden until they are fixed:

- the cat list is not a valid `.xlsx`, or has no sheet with `No` and `Breed` columns,
- a required column is missing or appears twice, or there is no session column with judges,
- a cat row has a missing, invalid or repeated catalog number, an unknown show class, a category
  that is not a number, more than one WCF group ticked, or an invalid owner email,
- the judges sheet lists a judge twice or has an invalid email,
- an exhibitor list is not a valid file or has no header row with `No` and `Email`.

**Warnings** do not stop the import. They are shown open, in a box headed **WARNING**, so the admin
sees them before importing: differences between the files (and which value is used), cats missing
from one of the files, owners without an email, damaged phone numbers, ignored columns, and judges
that are not in the judges sheet.

## Future improvements for import file format

- Keep the headers above unchanged; the order may change freely.
- Add the judges sheet (letter, name, email, optionally the steward), so judges are assigned
  without manual work, and `Birthday` and `WCF ID` columns.
- Keep breed and colour consistent between the cat list and the exhibitor lists (8 cats differ in
  the 2024 files), and include all cats of the cat list in the exhibitor lists (10 are missing).
- Upload the exhibitor lists as downloaded: opening and re-saving them in a spreadsheet program
  can damage phone numbers (`+48-662455358` becomes `-662455310`).
- Include "Out of competition" cats too, or confirm they are left out on purpose. In the 2024
  file, catalog numbers 45–47, 79, 83, 85, 88, 91, 92, 99, 103 and 104 are missing, and cat 3 is
  "Out of competition" in the catalog but `P.H. - WC` in the spreadsheet.
- The tick columns are redundant with `WCF Skupina` and can be dropped.

## Temporary simplifications (revisit later)

- `cats.name`, `cats.birthday`, `cats.owner` and `cats.wcf_id` are optional because the current
  spreadsheet does not contain them. Make them required again once the import provides them.
- `events.steward` is optional; stewards can be chosen during import or set later.
- Sessions are only distinguished by the event name (`Sobota 1 – Judge A`), there is no session
  field on events.
- `catalog_number`, `show_class`, `wcf_group` and `category` live on `cats`, which assumes the cat
  data is recreated for every show.
- Judges are not checked for breed qualifications. Users need no role: the app derives judge,
  steward, chief steward and exhibitor from events, shows and cat owners.
