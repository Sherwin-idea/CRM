# CRM

A private, two-person CRM for our online print-on-demand business: contacts, orders, profit tracking, tasks, Gmail and more. It runs on desktop and phone.

> **Status:** Phase 1 done: login, Contacts, Companies, Interactions.
> **Live site:** https://crm-red-kappa-83.vercel.app
> The name "CRM" is a placeholder. Change `NEXT_PUBLIC_APP_NAME` once we pick a name.

---

## Tools we use (and why)

| Tool | What it does for us | Cost |
|---|---|---|
| **Next.js** (v16) + TypeScript | The app itself: pages and server code in one project | Free |
| **Tailwind CSS + shadcn/ui** | Styling and ready-made buttons, cards and forms | Free |
| **Supabase** | Our shared database (Postgres) and logins. Database `crm-db`, region Canada (Central), created and managed through Vercel → Storage | Free tier |
| **Vercel** | Hosts the website at a public URL and rebuilds it on every GitHub push. Project `crm` | Free (Hobby) |
| **GitHub** | Stores the code and its history | Free |

---

## How login works

- The login screen shows both names. Tap yours and type your **6-digit passcode**.
- **5 wrong passcodes in a row locks that person out for 15 minutes.**
- Forgot your passcode? Your partner can set a new one in **Settings → Partner forgot their passcode?** (this also unlocks you).
- Change your own name, colour or passcode in **Settings**.
- **No emails are involved.** Behind the scenes each person has a Supabase login with a hidden placeholder address
  (`…@crm.invalid`) and the passcode as the password.
- The very first visit (when nobody exists yet) shows a one-time **setup** screen to create both people. It closes itself
  for good once used.
- Security: signed-out visitors are sent to the login page, and the database refuses every request that isn't from a
  signed-in partner (Row Level Security). Both partners can see and edit all shared data.

---

## Run it on this computer

This project uses a **portable copy of Node.js** stored in `.tools/node` (nothing is installed into Windows).
Every time you open a new PowerShell window, tell it where that Node.js is first:

```powershell
$env:Path = "$PWD\.tools\node;" + $env:Path
```

(Run that from inside the project folder.) Then:

```powershell
npm install      # only needed the first time, or after pulling new code
npm run dev      # starts the app at http://localhost:3000
```

Press `Ctrl + C` in the window to stop it. **Note:** the local app uses the *same* database as the live site.

**If `.tools/node` is missing** (for example on a fresh computer), either install Node.js LTS from nodejs.org,
or download the "Windows Binary (.zip)" from nodejs.org, unzip it, and rename the folder to `.tools/node`.

**If PowerShell says "running scripts is disabled":** type `npx.cmd` instead of `npx` (and `npm.cmd` instead of `npm`).

---

## Changing the database

Database changes live in `supabase/migrations/` as numbered SQL files (`0001_…sql`, `0002_…sql`, …).
To apply any new ones to the database:

```powershell
npm run db:migrate
```

Each file runs once, in order; the database remembers which ones it has already applied (table `_migrations`).
Never edit a migration that has already been applied. Add a new numbered file instead.

---

## Environment variables (the private settings file)

The app needs a few settings, like the database address and keys, that must **never** be put on GitHub.

**You don't copy keys by hand.** The database was created from **Vercel → project → Storage → Supabase**,
so Vercel adds the database keys to the live site automatically. To copy them to this computer
(a private `.env.local` file), run from the project folder:

```powershell
npx vercel login               # first time only; Vercel emails you a 6-digit code to confirm
npx vercel link --project crm  # first time only
npx vercel env pull .env.local # re-run whenever keys change in Vercel
```

`.env.local` is listed in `.gitignore`, so Git ignores it automatically. `.env.example` documents which settings exist.

| Variable | Secret? | What it is |
|---|---|---|
| `NEXT_PUBLIC_APP_NAME` | No | The name shown in the app and browser tab |
| `NEXT_PUBLIC_APP_TIME_ZONE` | No | Business time zone for "today" / "overdue". Default `America/Edmonton` |
| `NEXT_PUBLIC_SUPABASE_URL` (or `SUPABASE_URL`) | No | Your Supabase project's web address |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `…_ANON_KEY`) | No* | Key the browser uses to talk to Supabase. Safe to expose: the database's security rules decide what it can do. |
| `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`) | **Yes** | Full-access database key, server code only (creating logins, passcode lockouts) |
| `POSTGRES_URL_NON_POOLING` | **Yes** | Direct database connection, used only by `npm run db:migrate` |

The app accepts either name in each row, because Vercel's Supabase integration has used both.

\* Anything starting with `NEXT_PUBLIC_` ends up in the browser. Never put a secret in a `NEXT_PUBLIC_` variable.

---

## Deploy

Vercel is connected to the GitHub repository. **Every push to the `main` branch automatically rebuilds and publishes the site.**
Pushes to other branches get a private "preview" URL, which is useful for testing before going live.

```powershell
git add .
git commit -m "Describe what changed"
git push
```

If a change includes a new migration, run `npm run db:migrate` **before** pushing, so the live site never
expects a table that doesn't exist yet.

---

## Folder map (plain English)

```
.tools/                 Portable Node.js, local only, not on GitHub
public/                 Images and files served as-is (icons, logos)
scripts/
  migrate.mjs           Applies database changes (npm run db:migrate)
supabase/migrations/    Database structure, as numbered SQL files
src/
  proxy.ts              Runs before every page: keeps you signed in, sends signed-out visitors to /login
  app/                  The pages. Each folder is a URL (e.g. app/(app)/contacts → /contacts)
    layout.tsx          Outermost frame (fonts, page titles, pop-up messages)
    (auth)/             Pages you see signed OUT: /login, /setup, plus sign-in/out code (actions.ts)
    (app)/              Pages you see signed IN, inside the sidebar / bottom-tab frame (layout.tsx)
      page.tsx          Home: follow-ups due, recent interactions
      contacts/         List, new, detail (with interactions timeline), edit
      companies/        List, new, detail, edit
      settings/         Name, colour, passcodes
      */actions.ts      "Server actions": the code that saves/deletes things, always checks you're signed in
  components/
    ui/                 shadcn/ui building blocks (button, card, input…)
    app-shell/          Sidebar, bottom tabs, account menu
    contacts/ companies/ interactions/   Forms and lists for each feature
  lib/
    auth.ts             "Who is signed in?" helpers
    passcode.ts         Passcode rules and the 5-tries lockout
    dates.ts            Time zone, "today", overdue/this-week highlighting
    types.ts            Shapes of database rows + dropdown labels (types, statuses, sources)
    data/               Reading data for pages (contacts, interactions)
    supabase/           Database connections (normal = as you; admin = full access, server only)
.env.example            Template for the private settings file
.env.local              Your private settings (downloaded with vercel env pull; never committed)
```

---

## Build phases

- [x] **Phase 0:** Project setup, Supabase, deploy to Vercel, open on a phone
- [x] **Phase 1:** Database, 6-digit passcode login, Contacts, Companies, Interactions
- [ ] **Phase 2:** Products, Inventory, Orders with automatic income/COGS/fees, Customer history
- [ ] **Phase 3:** Tasks, Deals pipeline, Calendar
- [ ] **Phase 4:** Budgeting, Projects, progress reports
- [ ] **Phase 5:** Dashboard and Reports with CSV export
- [ ] **Phase 6:** Store integration (platform to be chosen)
- [ ] **Phase 7:** Gmail and Google Calendar
- [ ] **Phase 8:** Phone app polish (PWA), quick-add, final testing
