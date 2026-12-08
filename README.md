# CRM

A private, two-person CRM for our online print-on-demand business: contacts, orders, profit tracking, tasks, Gmail and more. It runs on desktop and phone.

> **Status:** Phase 7 done: Gmail and Google Calendar (each person connects their own Google account in Settings). Dark mode added. A live store connection comes once the platform is chosen.
> **Live site:** https://crm-red-kappa-83.vercel.app
> The name "CRM" is a placeholder. Change `NEXT_PUBLIC_APP_NAME` once we pick a name.

---

## Tools we use (and why)

| Tool | What it does for us | Cost |
|---|---|---|
| **Next.js** (v16) + TypeScript | The app itself: pages and server code in one project | Free |
| **FullCalendar** (v6) | The calendar views | Free |
| **dnd-kit** | Drag and drop on the task and deal boards (mouse and touch) | Free |
| **Recharts** (v3) | Money charts | Free |
| **Tailwind CSS + shadcn/ui** | Styling and ready-made buttons, cards and forms | Free |
| **Supabase** | Our shared database (Postgres) and logins. Database `crm-db`, region Canada (Central), created and managed through Vercel → Storage | Free tier |
| **Vercel** | Hosts the website at a public URL and rebuilds it on every GitHub push. Project `crm` | Free (Hobby) |
| **GitHub** | Stores the code and its history | Free |
| **Google Cloud** (Gmail API, Google Calendar API) | Lets each of us connect our own Gmail and Google Calendar. Project "CRM" in Google Cloud Console | Free |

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

## How orders, money and stock work

All of this happens **automatically inside the database**, in one all-or-nothing step, whenever an order is
saved or its status changes. Nothing can end up half-updated.

| Order status | Money recorded | In-house stock |
|---|---|---|
| Paid / In production | Sales income, cost of goods (COGS), fees | not touched yet |
| Shipped / Delivered | same | taken out of stock |
| Cancelled | nothing | put back |
| Refunded | only the fees (payment processors usually keep them) | put back |

- **Sales income** = what the customer paid **minus tax**. Tax is stored separately (for GST reports later).
- **Cost of goods** per item = POD base cost + POD shipping, or the in-house unit cost, **locked in when the item is
  added to the order**. Changing a product's cost later never changes past profit.
- **Fees** are estimated from the order's sales channel (% + fixed, set in **Settings → Sales channels & fees**)
  and can be overwritten on each order with the real amount.
- **Profit** on an order = income − cost of goods − fees.
- **Customers:** a paid order turns a Lead into a Customer; a second order makes them a Repeat customer.
  Customer history (lifetime spend, average order, last order) ignores cancelled and refunded orders.
- **Restocks** add stock, update the product's **unit cost as a running average**
  (10 bought at $5 then 10 at $7 → $6), and record the purchase as **"Inventory purchases"**. That's cash spent
  but **not counted against profit**, because profit already counts each item's cost when it sells (otherwise
  stock would be counted twice).
- **Stock adjustments** (count correction, damaged, sample/giveaway, other) are logged with a reason.
  Every stock change is kept in the product's stock history and can't be edited or deleted.
- **Print-on-demand products never have stock.**
- Products used on orders can't be deleted. Mark them inactive instead.

---

## Importing orders from your store (CSV)

Until a store is chosen and connected live, orders come in as a CSV file: **Orders → Import**.

1. In your store, export orders as CSV (Shopify: *Orders → Export*; Etsy: *Shop Manager → Settings → Options →
   Download Data → Orders / Order Items*; WooCommerce: an order-export plugin). Or fill in the **Template** from the
   import page (delete its example rows first).
2. Pick the **sales channel** and the file. Nothing is saved yet.
3. **Match the columns.** Common Shopify/Etsy/WooCommerce/Square headings are recognised automatically; fix any wrong
   guess. Your choices are remembered per channel.
4. **Check** the preview:
   - **Will import**: new orders.
   - **Already imported**: same store order number on the same channel, so it's skipped. Uploading a file twice is safe
     (the database itself refuses duplicates).
   - **Not paid yet** (pending/on-hold): skipped until they're paid.
   - **Needs attention**: something unreadable (e.g. a price), so it's skipped, with the reason shown.
   - **Products** are matched by SKU, then name (`Tee - M / Black` matches `Tee`). Anything new: pick an existing
     product, add it as a new product (enter its cost so profit is right), or keep just the name.
   - **Customers** are matched by email (or exact name when there's no email); new ones are added to Contacts unless
     you untick that.
   - **Fees**: taken from the file if it has a fee column, otherwise estimated from the channel's fee settings (marked *).
5. **Import.** Everything goes in at once (all or nothing) through the same automation as hand-entered orders: stock,
   money entries, customer history, dashboard and reports update immediately.

**Undo:** the import page lists past imports. Undo deletes that import's orders (stock and money go back) and the
contacts/products it created, if nothing else uses them. Each imported order shows its **store order number**, and you
can search by it on the Orders page.

---

## Money, budgets and projects

- **Money → Entries** lists every income and expense. Orders and restocks add theirs automatically; add everything
  else (ads, samples, packaging, software, design tools…) with **Add income / expense**.
- **Automatic entries are locked**: change the order or restock instead. The only thing you can change on them is
  which project they count toward. Hand-made entries can be edited or deleted freely. (Enforced by the database.)
- **GST/HST**: off until you turn it on in **Settings** (set the rate: 5 for GST, 13/15 for HST). Amounts are entered
  *before* GST; the GST box fills in automatically and can be overwritten. Order tax is recorded as GST collected.
- **Money → Overview**: this month's income, expenses and net profit; charts of income vs expenses, net profit trend
  and spending by category (each has "Show as table").
- **Money → Budget**: plan an amount per category for a month, see actual and what's left (red when over).
  "Copy last month's plan" fills in the categories you haven't planned yet.
- **Categories** are managed in **Settings**. Built-in automatic ones (Sales, COGS, fees, inventory purchases) can
  be renamed but not deleted; others can be deleted once nothing uses them.
- **Projects** group tasks (progress = share of tasks done), track spending against a budget (expenses linked to
  the project), and keep a log of progress updates. **Progress report** opens a one-page printable summary;
  use the browser's print dialog to print or "Save as PDF".

---

## Dashboard and reports

- **Home** is the dashboard: anything overdue for the team, today's and this month's sales, net profit this month
  (after cost of goods, fees and expenses), orders not shipped yet, the repeat-customer rate, your tasks due soon,
  events coming up, top products this month, open deal value by stage, project progress, low stock, follow-ups and
  recent interactions. Click a tile to open the page or report behind it.
- **Reports** has eight tabs: Sales & profit (by month, channel, product), Product margins (planned vs actual),
  Customers (repeat rate, top customers), Pipeline (open value, win rate), Activity (interactions and tasks per person),
  Income & budget (by month, by category, budget vs actual), Inventory value, and GST collected vs paid.
- **Filters:** pick a period (this month, last month, this quarter, year to date, last 12 months, last year, all time
  or custom dates) and, where it makes sense, one person. The filters live in the page address, so a bookmarked
  report keeps them.
- **CSV:** every table has a **CSV** button that downloads exactly the rows you see, ready for Excel or Google Sheets.
  Money columns are plain dollars (e.g. `1234.50`), marked "(CAD)" in the header.
- **Sales** count orders that weren't cancelled or refunded. Revenue excludes tax and includes shipping charged.
  Per-product numbers share each order's discount and fees across its items by value; shipping stays at order level.
- The dashboard and Reports use the same calculations, so their numbers always match.

---

## Tasks, deals and the calendar

- **Tasks** have an assignee, priority, status (To do / In progress / Done), due date, and can be linked to a contact,
  deal and/or product (projects in Phase 4). The Tasks page opens on **your** tasks, grouped Overdue / Today /
  This week / Later. Switch to **Board** to drag tasks between columns. Tick the circle to complete a task.
- **Deals** are for wholesale, bulk orders, collaborations and retail partners (normal purchases are Orders).
  Drag deals across the pipeline (New → Contacted → Proposal → Negotiation → Won / Lost), or use the stage
  buttons on a deal's page. Won/lost deals get a close date automatically. Interactions can be logged on a deal;
  they also appear on the deal's contact's timeline.
- **Drag & drop on phones:** press and hold a card for a moment, then drag.
- **Calendar** shows your events plus, automatically, open task deadlines, follow-ups and open deals' expected close
  dates. Click a day to add an event or a task. Click an event to edit or delete it.
- **Highlighting everywhere:** red = overdue, amber = due today, blue = due this week.
- **Time zone:** "today" and event times use `NEXT_PUBLIC_APP_TIME_ZONE` (default `America/Edmonton`).
  Note: current time-zone data has Edmonton on UTC−6 all year.

To re-check all of the above in seconds after any change to the database code:

```powershell
npm run db:test
```

It runs ~45 checks (including importing and undoing orders) inside a transaction that is rolled back, so it never leaves data behind.

---

## Gmail and Google Calendar

Each of you connects **your own** Google account in **Settings → Your Google account → Connect Google account**.

- **Contact page → Emails:** your 10 latest emails with that contact's address, read live from your Gmail
  (only you see yours). **Log** adds one to the Interactions timeline; the same email can't be logged twice.
  Click a subject to open the conversation in Gmail.
- **Contact page → Send email:** writes a plain-text email from your Gmail. It's logged on the timeline
  automatically, with an optional follow-up date.
- **Calendar → Google:** events you add, edit or delete in the CRM are copied to the Google Calendar of the
  person who created them, so you get Google's reminders on your phone. Change CRM events in the CRM; edits made
  to the copy in Google aren't copied back.
- **Google → Calendar:** your own Google events show on the CRM calendar in grey, view-only. Click one to open it
  in Google Calendar. (The CRM's own copies are hidden there so nothing shows twice.)
- If Google is unreachable, everything else still works and a yellow message says what didn't sync.

**Privacy and safety**

- The app asks for only: read Gmail, send Gmail, and edit calendar events. Gmail searches only for the contact's
  address, but Google's "read" permission technically covers the whole mailbox.
- Google gives the app a long-lived key per person. It's stored **encrypted** (with `GOOGLE_TOKEN_KEY`) in the
  `google_connections` table, which browsers can't read at all, even when signed in.
- **Disconnect** (in Settings) cancels the key at Google and deletes it here. You can also remove access from
  your Google account: myaccount.google.com → Security → Third-party connections.
- The app is **unverified** by Google (verification costs money for apps that read mail and isn't needed for
  our own use). When connecting, Google shows "Google hasn't verified this app": click **Advanced → Go to CRM**.
  Leave all the boxes ticked; untick one and that feature stays off (Settings shows which).

**One-time Google Cloud setup** (already done; repeat only on a new Google Cloud project)

1. console.cloud.google.com → new project **CRM** → APIs & Services → Library → enable **Gmail API** and
   **Google Calendar API**.
2. **Google Auth Platform → Branding:** app name, support email. **Audience:** External, then **Publish app**
   (status "In production"; in "Testing" Google disconnects everyone every 7 days).
   **Data Access:** add the scopes `gmail.readonly`, `gmail.send`, `calendar.events`.
3. **Clients → Create client → Web application**, with these **Authorized redirect URIs**:
   `https://crm-red-kappa-83.vercel.app/api/google/callback` and `http://localhost:3000/api/google/callback`.
4. Put the client ID and secret in Vercel (see Environment variables), redeploy, and `vercel env pull`.

---

## Light and dark mode

Choose **Light**, **Dark** or **Match my device** from your avatar menu (bottom of the sidebar on a computer,
top-right on a phone) or in **Settings → Appearance**. "Match my device" is the default: the app follows your
phone or computer's own setting and switches with it.

- The choice is saved **in this browser only** (each phone or computer remembers its own), not in the database.
- Pages open already in the right colours (a small script runs before the page appears, so no white flash).
- Printable project reports always stay light, so they print on white paper.
- How it works: the `next-themes` package adds `class="dark"` to the page; colours come from the
  light and dark lists at the top of `src/app/globals.css`.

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
| `GOOGLE_CLIENT_ID` | No | Identifies this app to Google (Google Cloud → Clients) |
| `GOOGLE_CLIENT_SECRET` | **Yes** | The app's password with Google (same page). Added to Vercel by hand |
| `GOOGLE_TOKEN_KEY` | **Yes** | Encrypts the Google keys we store. 32 random bytes as base64. **Never change it** once people have connected (they'd have to reconnect). Make one with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |

The app accepts either name in the Supabase rows, because Vercel's Supabase integration has used both.
The three `GOOGLE_` settings are added by hand in **Vercel → project → Settings → Environment Variables**
(tick Production, Preview and Development), then copied here with `vercel env pull`. Without them the app
works normally and Settings says Google isn't set up.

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
public/                 Files served as-is (icons, the order-import template CSV)
scripts/
  migrate.mjs           Applies database changes (npm run db:migrate)
  test-db-automation.mjs  Checks order/money/stock automation (npm run db:test), leaves no data
supabase/migrations/    Database structure, as numbered SQL files
src/
  proxy.ts              Runs before every page: keeps you signed in, sends signed-out visitors to /login
  app/privacy/          Public privacy policy (Google requires one for Gmail/Calendar access)
  app/                  The pages. Each folder is a URL (e.g. app/(app)/contacts → /contacts)
    layout.tsx          Outermost frame (fonts, page titles, pop-up messages)
    (auth)/             Pages you see signed OUT: /login, /setup, plus sign-in/out code (actions.ts)
    (app)/              Pages you see signed IN, inside the sidebar / bottom-tab frame (layout.tsx)
      page.tsx          Home dashboard: overdue, sales, profit, tasks, pipeline, projects, low stock, activity
      tasks/            List + Board views, new, task page (= edit)
      deals/            Pipeline board, new, detail (stage buttons, interactions, tasks), edit
      calendar/         Month / week / day / list calendar with event add/edit dialog
      interactions/     Shared code for logging interactions on contacts and deals
      projects/         List, new, project page (tasks, money, updates log), edit
      money/            Overview (charts), Entries (list, add, edit), Budget
      reports/          Report tabs with period/person filters and CSV buttons
      orders/           List, new, detail (status buttons, money, books entries), edit
        import/         CSV order import (upload → match columns → check → import) and past imports with Undo
      contacts/         List, new, detail (customer history + interactions timeline), edit
      companies/        List, new, detail, edit
      products/         Catalog, new, detail (margin, stock, restock/adjust), edit
      inventory/        In-house stock levels, low-stock alerts, stock value
      settings/         Name, colour, passcodes, Google account, sales channels & fees
    (print)/            Printable pages without the app frame (project progress report)
    signout/            Clears a sign-in that no longer matches a person
    api/calendar/       Feeds the calendar, plus your Google events (signed-in only)
    api/google/         connect = send you to Google's approval page; callback = Google sends you back here
    api/reports/        CSV downloads for report tables (signed-in only)
      */actions.ts      "Server actions": the code that saves/deletes things, always checks you're signed in
  components/
    ui/                 shadcn/ui building blocks (button, card, input…)
    app-shell/          Sidebar, bottom tabs, account menu (with light / dark choice)
    theme-provider.tsx  Turns on light / dark / match-my-device
    theme-choice.tsx    The Light / Dark / Match my device buttons
    contacts/ companies/ interactions/ products/ inventory/ orders/ tasks/ deals/ calendar/ money/ projects/ reports/   Per-feature pieces
    kanban.tsx          Reusable drag-and-drop board (tasks and deals)
  lib/
    auth.ts             "Who is signed in?" helpers
    passcode.ts         Passcode rules and the 5-tries lockout
    dates.ts            Time zone, "today", overdue/this-week highlighting
    money.ts            Dollars ↔ cents, CAD formatting, fee estimates
    months.ts           "YYYY-MM" month helpers for budgets and charts
    photos.ts           Product photo storage (bucket "product-photos")
    report-range.ts     Report periods (this month, year to date, custom?)
    report-table.ts     Report table shape, cell formatting, CSV export
    google/             Gmail + Google Calendar: config (settings, permissions), crypto (key encryption),
                        connection (sign-in, keys, calling Google), gmail, calendar, mime (building emails)
    order-import.ts     Reading CSV files, guessing columns, turning rows into orders (store-independent)
    types.ts            Shapes of database rows + dropdown labels (types, statuses, sources)
    data/               Reading data for pages (contacts, interactions, catalog, orders, tasks, deals, calendar, money, projects,
                        reports = every report's numbers, dashboard = Home's numbers, imports)
    supabase/           Database connections (server: as you / admin; client: browser, photo uploads only)
.env.example            Template for the private settings file
.env.local              Your private settings (downloaded with vercel env pull; never committed)
```

---

## Build phases

- [x] **Phase 0:** Project setup, Supabase, deploy to Vercel, open on a phone
- [x] **Phase 1:** Database, 6-digit passcode login, Contacts, Companies, Interactions
- [x] **Phase 2:** Products, Inventory, Orders with automatic income/COGS/fees, Customer history
- [x] **Phase 3:** Tasks, Deals pipeline, Calendar
- [x] **Phase 4:** Budgeting, Projects, progress reports
- [x] **Phase 5:** Dashboard and Reports with CSV export
- [x] **Phase 6:** Store integration: CSV order import from any store (live connection once a platform is chosen)
- [x] **Phase 7:** Gmail (read, log, send) and two-way Google Calendar
- [x] **Extra:** Dark mode (light, dark or match my device)
- [ ] **Phase 8:** Phone app polish (PWA), quick-add, final testing
