# Archeion, screen by screen

A tour of the app, each screen with what it shows and the decision behind it. Every name, document
and amount comes from the sample drive (`pnpm local:seed`) and is made up. The app is in Brazilian
Portuguese, its reference language; English is a click away in the account menu.

The screenshots come from `pnpm showcase:screenshots`, run on the seed with the app up (`pnpm dev`).
The run only looks: it opens dialogs, but it creates, changes and deletes nothing.

## Signing in

![The sign-in page: a short pitch, four feature cards and the sign-in card with email and password](screenshots/01-sign-in.png)

**Sign-in.** Email and password, checked by the API, which keeps the session in the database and gives
the browser only an `HttpOnly`, `__Host-` session cookie. Anyone can create an account, and it opens
once the address is confirmed through a link sent by email; a forgotten password is chosen again the
same way. Each emailed link works once, for a short time, and only after a click on its page, so a
mail scanner that opens links cannot use it up. Sign-up and the forgotten password answer the same
whether or not the address has an account. Language and theme can be chosen before signing in.

## The drive

![My files: quick access cards above the list of folders and files](screenshots/02-my-files.png)

**My files.** Quick access holds the files touched last, and the list below shows folders and files
with size and date. From the toolbar you can:

- sort by name, size or date;
- group by kind;
- switch between list and grid;
- open the details panel.

The usage meter in the sidebar is the same count the API checks a new upload against.

![My files in the dark theme](screenshots/03-my-files-dark.png)

**Dark theme.** Every colour is a token with a value in each theme, and a test checks the contrast of
the text in both (WCAG 2.2 AA). The theme follows the system unless the person picks one.

![The New menu open: new folder, upload files, upload a folder, new text file, new Markdown note](screenshots/04-new-menu.png)

**The New menu.** Files and whole folders go from the browser straight to storage through a signed
POST; the API never handles the bytes. The menu says where the files go and the size limit.
Dropping files on the page or pasting them works too.

![A folder in grid view, folders above files](screenshots/05-folder-grid.png)

**Grid view.** The same folder as cards, folders first. The choice of view is kept per browser, as
a preference, never as data.

![Favorites with the details panel open on a rental contract](screenshots/06-details.png)

**Details panel.** Beside any list, it shows the selected item:

- what it is, where it lives and when it changed;
- its share links and notes;
- its history;
- the text the indexer read;
- a summary, when a model is set up.

The panel stays open from page to page.

## Opening files

![A PDF in the preview, with page navigation, zoom and search](screenshots/07-preview-pdf.png)

**PDF preview.** pdf.js, loaded only when a PDF is opened. It offers pages, zoom and search inside
the document, and the arrows walk the folder's other files ("Arquivo 17 de 25"). The preview lives
in the address (`?preview=<id>`): the browser's Back closes it, and a reload opens it again.

![A Markdown file in the preview, dark theme, drawn as headings, lists and a link](screenshots/08-preview-markdown-dark.png)

**Markdown, and any text file.** These are drawn as React elements, never as HTML from the file:
raw HTML is dropped, and only `http(s)` and `mailto` links survive. Word documents are drawn
outside the page and shown in a sandboxed frame. Text files can be edited in place, and every save
keeps the earlier version.

## Finding things

![The "Ir para…" palette filtering to two contracts](screenshots/09-command-palette.png)

**Command palette.** Ctrl+K reaches any page, any action (new folder, upload, theme) and any file
by name, from the keyboard. Single-key shortcuts exist too, and the person can turn them off.

![Search results for "nota": by name, similar names, and matches inside three files](screenshots/10-search.png)

**Search.** One query, three answers:

- names that contain it;
- names that are close ("Talvez você procure");
- the files whose text contains it, with the match highlighted.

The text comes from a background worker that reads PDF, Word, Excel and plain text after each
upload. Filters narrow by place, kind, date and size.

## Sharing

![Shared: the files with an active link, and every public link grouped by kind](screenshots/11-shared.png)

**Shared.** Everything that is public right now, in one place:

- links to files;
- requests for files, where someone without an account sends files into a folder;
- public albums.

Each link shows when it expires and how often it was opened, and can be extended or revoked.

![The share dialog: expiry, access limit, optional password, and the active link](screenshots/12-share-dialog.png)

**Share dialog.** A link has an expiry, an optional limit of openings and an optional password. Only
the SHA-256 of its token is stored, so the link appears once and cannot be shown again. Passwords use
Argon2id, and wrong ones are counted per address and per link in the database. Behind a password,
the public page shows nothing, not even the file's name, until the right one.

## Photos and collections

![Photos grouped by the month they were taken](screenshots/13-photos.png)

**Photos.** Every image in the drive, grouped by the month it was taken, read from its EXIF data.
The upload date stands in when the photo has none. Grouping and tile size can change.

![The collection "Lisboa 2025" in grid view](screenshots/14-collection.png)

**Collections.** A collection gathers files from different folders without moving them. It can be
shared as a public album.

## Knowing what is there

![Documents: monthly spending chart above a table of invoices, receipts and contracts](screenshots/15-documents.png)

**Documents.** Invoices, receipts, payslips and contracts with the fields a model read from them:
kind, date, amount and counterparty. The page filters, charts spending per month and exports CSV.
What the model returns goes through a schema, and a doubtful field becomes empty, never a guess.

![Storage: what the space is made of, likely copies, old files, and space per folder](screenshots/16-storage.png)

**Storage.** What fills the space, by kind and by folder, plus three things worth clearing:

- the largest files;
- likely copies (the same content under two names);
- files nobody touched in 180 days.

The trash and the old versions are counted apart, so their weight is visible.

![Activity: a day-by-day history with filters by kind of event](screenshots/17-activity.png)

**Activity.** What happened to the drive, newest first: created, renamed, moved, shared, opened by
a link, received. The kind of event filters it. A file opened through a public link appears without
saying who opened it.

## Safety nets

![The "Voltar no tempo" dialog for the folder Trabalho](screenshots/18-rewind.png)

**Rewind a folder.** It puts a folder back as it was at a moment in the past. What was created after
that moment goes to the trash, and what was deleted since comes back from it. The plan is shown
before anything changes, and a background worker applies it, one rewind per person at a time.

![Rules: a form to create a rule and the list of active rules](screenshots/19-rules.png)

**Rules.** A new file whose name has certain words goes straight to a folder: "nota fiscal" ends up
in 2026. The first matching rule wins, and files uploaded straight into another folder stay where
they were put.

![Trash with one file, its original folder, size and the date it will be deleted](screenshots/20-trash.png)

**Trash.** Moving to the trash can be undone from the notice that confirms it, and nothing is lost
for 30 days. Share links of a trashed item stop working and stay revoked after a restore. "Excluir
para sempre" asks first, with the focus starting on Cancel.

![Account and security: email, password, open sessions and the security trail](screenshots/21-account.png)

**Account and security.** A new email address takes over only once the link sent to it is opened,
and changing the password ends every other session; both ask for the current password. The open
sessions can be named and ended, without an address or a device: only when each began and was last
used. The security trail lists sign-ins, password and email changes, links created and revoked, and
permanent deletions. Deleting the account erases the person's data and asks for the password again
when the last sign-in is more than a few minutes old.

## On a phone

<p>
  <img alt="My files on a phone: a compact toolbar, the filter and quick access" src="screenshots/22-phone.png" width="300">
  <img alt="The navigation drawer open on a phone, dark theme" src="screenshots/23-phone-drawer-dark.png" width="300">
</p>

**Phone.** The app works from 320 px up without sideways scrolling, which the browser tests check.
The toolbar collapses to icons with labels for screen readers, and the sidebar becomes a drawer.
Menus and dialogs give a finger 44 px targets. A toast never covers what a person taps or tabs to:
the page keeps room at its foot for it.
