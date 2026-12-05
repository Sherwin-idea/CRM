# CRM

A private, two-person CRM for our online print-on-demand business: contacts, orders, profit tracking, tasks, Gmail and more. It runs on desktop and phone.

> **Status:** Phase 0 (setup). The app shows a "setup check" page that confirms hosting and the database connection work.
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

Press `Ctrl + C` in the window to stop it.

**If `.tools/node` is missing** (for example on a fresh computer), either install Node.js LTS from nodejs.org,
or download the "Windows Binary (.zip)" from nodejs.org, unzip it, and rename the folder to `.tools/node`.

---

## Environment variables (the private settings file)

The app needs a few settings, like the database address and keys, that must **never** be put on GitHub.

**You don't copy keys by hand.** The database was created from **Vercel → project → Storage → Supabase**,
so Vercel adds the database keys to the live site automatically. To copy them to this computer
(a private `.env.local` file), run from the project folder:

```powershell
npx vercel login               # first time only: confirm in the browser
npx vercel link                # first time only: pick the CRM project
npx vercel env pull .env.local # re-run whenever keys change in Vercel
```

`.env.local` is listed in `.gitignore`, so Git ignores it automatically. `.env.example` documents which settings exist.

| Variable | Secret? | What it is |
|---|---|---|
| `NEXT_PUBLIC_APP_NAME` | No | The name shown in the app and browser tab |
| `NEXT_PUBLIC_SUPABASE_URL` (or `SUPABASE_URL`) | No | Your Supabase project's web address |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`) | No* | Key the browser uses to talk to Supabase. Safe to expose: the database's security rules decide what it can do. |
| `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`) | **Yes** | Full-access database key for server code only (used from Phase 1) |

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

---

## Folder map (plain English)

```
.tools/             Portable Node.js, local only, not on GitHub
public/             Images and files served as-is (icons, logos)
src/
  app/              The pages. Each folder is a URL (e.g. app/contacts → /contacts)
    layout.tsx      The frame around every page (fonts, page title)
    page.tsx        The home page
    globals.css     Colors and base styles
  components/
    ui/             shadcn/ui building blocks (button, card, badge…)
  lib/
    config.ts       App-wide settings (app name)
    supabase/       Code that talks to the database
.env.example        Template for the private settings file
.env.local          Your private settings (you create this; never committed)
components.json     shadcn/ui configuration
next.config.ts      Next.js configuration
package.json        List of libraries the app uses, and its commands
```

---

## Build phases

- [ ] **Phase 0 (in progress):** Project setup, Supabase, deploy to Vercel, open on a phone
- [ ] **Phase 1:** Database, login (each person taps their name and enters their own 6-digit passcode), Contacts, Interactions
- [ ] **Phase 2:** Products, Inventory, Orders with automatic income/COGS/fees, Customer history
- [ ] **Phase 3:** Tasks, Deals pipeline, Calendar
- [ ] **Phase 4:** Budgeting, Projects, progress reports
- [ ] **Phase 5:** Dashboard and Reports with CSV export
- [ ] **Phase 6:** Store integration (platform to be chosen)
- [ ] **Phase 7:** Gmail and Google Calendar
- [ ] **Phase 8:** Phone app polish (PWA), quick-add, final testing
