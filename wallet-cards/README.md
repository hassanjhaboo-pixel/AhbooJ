# Wallet Cards

Digital loyalty cards for local businesses: a customer joins from a link or QR,
gets a card on their phone, and staff stamp it at the counter. One app serves every
client business. Separate from Ahbooj OS, with its own database and its own Vercel project.

See `BUILD-PLAN.md` for the seven build steps and what each one adds.

## Set up (once)

1. **Database.** Create a new Supabase project (not the AhbooJ Desserts one) in
   East US (North Virginia), next to Vercel's default server region.
   In its SQL Editor, run `db/001_core.sql`, then `db/002_accounts.sql`, then `db/003_messages.sql`,
   then `db/004_speed_and_followup.sql`,
   then `db/005_operator.sql`, then `db/006_logos.sql`, then `db/007_counter_devices.sql`, then `db/008_page_and_booking.sql`, then `db/009_google_wallet.sql`, then `db/010_client_profile.sql`, then `db/011_perks.sql`, then `db/012_change_log.sql`.
   To try it out, also run `db/seed_demo.sql`. Each file is safe to run twice.
2. **Connection string.** In Supabase, open Connect, choose the Transaction pooler
   (port 6543) and copy the URI. That is `DATABASE_URL`.
3. **Hosting.** In Vercel, import this repo as a new project and add `DATABASE_URL`
   (Production and Preview). The import screen only lists folders on the repo's
   default branch, so after the first deploy open Settings and set:
   - Build and Deployment, Root Directory: `wallet-cards`
   - Environments, Production, branch: the branch this app is built on
   A push to that branch then builds the app. Add `APP_URL` once the address is known.
4. **Your own login.** Add `OPERATOR_SETUP_CODE` in Vercel, redeploy, then open
   `/setup` and make the operator login with it. `/setup` closes for good once an
   operator exists, so the code can be deleted afterwards.

| Variable | What it is |
|---|---|
| `DATABASE_URL` | The transaction pooler URI from step 2. Server only, never shown to browsers. |
| `APP_URL` | The site's address, e.g. `https://cards.example.com`. Used in share links. |
| `OPERATOR_SETUP_CODE` | A made-up code of 12 or more characters, typed once on `/setup`. |
| `BRAND_NAME` | Optional. Shown in the browser tab on pages with no business of their own. |

## Work on it locally

```
cp .env.example .env.local   # fill in DATABASE_URL and APP_URL
npm install
npm run dev                  # http://localhost:3000/j/demo-nails
npm test                     # card rules and codes, no database needed
npm run test:db              # join and card against the database in DATABASE_URL
npm run test:counter         # logins, PINs and the counter against DATABASE_URL
npm run test:owner           # due back, gone quiet and card setup against DATABASE_URL
npm run test:messages        # message log, consent and wording against DATABASE_URL
npm run test:booking         # business page, booking, plan extras against DATABASE_URL
npm run test:profile         # client profile, notes and brand kit against DATABASE_URL
npm run test:wallet          # Google Wallet passes against DATABASE_URL, with a stand-in for Google
npm run test:perks           # birthdays, streaks, offers, packages and credit against DATABASE_URL
npm run test:changelog       # the console's change logs and "what they use" against DATABASE_URL
```

`npm run test:db`, `test:counter`, `test:owner` and `test:messages` write test rows (customers, businesses,
logins). Point them at a local or test database, not a live one.

## Who logs in where

| Who | Where | How |
|---|---|---|
| Operator (you) | `/login`, then `/admin` | WhatsApp number and password. Made once on `/setup`. |
| Business owner | `/login`, then `/owner` | WhatsApp number and password. You make a one-time link on the business page and send it on WhatsApp; they set their password with it. The same button makes a reset link. |
| Contractor | `/login`, then `/partner` | WhatsApp number and password, from a one-time link you make on their page under Contractors. They log leads and see their own clients and earnings. |
| Staff | `/counter/<business>` | A 4 to 6 digit PIN the owner sets on `/owner`. Lasts 12 hours on that device. |
| Customer | `/c/<token>` | No login. The card link is the key. |
| Booking customer | `/p/<business>/book`, then `/bk/<token>` | No login. The booking link is the key; it lets them see, add to calendar or cancel that one booking. |

Five wrong passwords or PINs lock that number or counter for 15 minutes. Passwords
and PINs are stored as scrypt hashes; login links and sessions as SHA-256 hashes.

## Counter screens

The counter's PIN pad only opens on a phone or tablet that has been approved. In the owner's
dashboard (or the console's business page) tap "Set up a counter screen", open that link on the
shop's device within 30 minutes and tap the button. See SECURITY.md for why.

## Website and booking (Plus and Pro)

Plus clients get a business page at `/p/<business>`: name, logo, prices, photos, hours, map
and their loyalty card. Pro adds online booking at `/p/<business>/book`. Picking the plan on
the client's page switches these on; the "Website and booking" panel switches them by hand.

- Owners set it up under **Website** (or you do, from "Set up their page").
- Requests wait under **Bookings** until the owner confirms, unless "confirm straight away" is on.
  Confirming opens a ready WhatsApp message to the customer. No messages are sent automatically.
- Guarded against: double booking (one booking per slot at a time, checked inside a lock),
  bots (hidden field and 8 requests an hour per address), one number hogging the diary
  (3 open bookings each), and other businesses (every row is matched on the business id).

## Client profile and brand kit

On a client's page in the console, "Open client profile" keeps everything about them in one place:
the details their business page is built from (one-liner, about, known for, why clients choose
them, directions, TikTok, Facebook, review link), your private notes (their clients, how they
talk, fonts, goals, anything else), and a brand kit of up to 30 pictures. Kit pictures are private;
one tap makes one the card logo or adds it to their page photos. Owners edit the same page
details under their Website tab.

## Extra perks and offers

All optional, switched on under **Card setup, Extra perks**. Each one shows on the customer's card,
on the counter and on the Google Wallet pass, and every dashboard panel has a "How this helps" note.

- **Birthday treat.** Customers add their birthday on their card (or staff add it under Notes).
  The treat is theirs any day of their birthday month, once a year; the counter shows it and
  staff tap "Give birthday treat". Owners get a Birthdays list and a birthday message.
- **Card anniversary.** Customers a year or more on the card show up in the two weeks before
  the date, with a thank-you message.
- **Streak.** An extra stamp when someone comes back within the streak window. The card shows
  the real "come back by" date.
- **Welcome back.** Extra stamps when someone returns after going quiet.
- **Second visit bonus.** Extra stamps on visit two, and a "Came once" list with its own message.
- **Partner perk.** A line of text for a deal with a neighbouring shop.
- **Packages and credit.** Staff sell a pack of sessions or add prepaid credit at the counter
  and tick them off; undo within 30 minutes.
- **Offers** (Offers tab). A treat and/or extra stamps per visit, on chosen weekdays, between
  two real dates (at most 120 days). Ideas for quiet days, win-back and T&T holidays fill the
  form. Anyone who comes in gets it; the audience only decides who gets the WhatsApp message.
  The operator can suggest an offer from the console; it waits for the owner's yes.

## Change logs

The console's **Changes** tab has two logs, and both refresh by themselves while open.

- **Client changes.** Every save by you, an owner or a counter screen is compared with the client's
  setup before it, and each difference is logged with who and when: card, perks, message wording,
  page, services and prices, booking rules, staff, counters, offers, plan and money. A change made
  straight in the database or by a script shows as "Outside the app". Filter by client and by part.
- **System changes.** The release notes in `src/lib/releases.ts` (add one with every release), each
  version that went live on Vercel (noted the first time the console opens on it), and your own
  system-wide actions such as adding clients and contractors or payouts.

Each client's page also has **What they use**: everything their plan includes, on or off, with the
date and person of the last change, as a share of the plan (for example 14 of 25, 56%). Parts from a
higher plan are listed as "Not in their plan".

## Google Wallet

Customers can add their card to Google Wallet from their card page. The pass shows their
stamps, next reward, level and the same scan code, in the shop's colour and logo, and it
updates by itself after every stamp, reward or undo, and when the owner edits the card.
The button stays hidden until both settings below are filled in.

1. Google Pay & Wallet Console (pay.google.com/business/console): make an issuer account and
   fill in the Business Profile. The Issuer ID is on the Google Wallet API page.
2. Google Cloud console: make a project, turn on the Google Wallet API, make a service account
   and download a JSON key for it.
3. Back in the Wallet console, under Users, invite the service account's email as a Developer.
4. In Vercel, set `GOOGLE_WALLET_ISSUER_ID` and `GOOGLE_WALLET_KEY` (paste the whole JSON file),
   then redeploy.
5. Until Google approves you, only your own and test Google accounts can save passes. Add one
   to a card, screenshot it, then press "Request publishing access" in the Wallet console.

The card page uses Google's official "Add to Google Wallet" button file
(`public/google-wallet/`, US English, since there is no Trinidad and Tobago version), as their brand
rules require. Do not redraw it or change its colours. To ask Google for publishing access, follow
`GOOGLE-WALLET-PUBLISHING.md`.

## Change a logo without the app

`npm run logo -- <picture> --slug <business-slug>` tidies the picture exactly as the
upload page does and writes two files: `logo-<slug>.webp` to look at, and
`logo-<slug>.sql`, one statement that saves it and bumps the version so every card
updates. Run that SQL in the Supabase SQL Editor, or have Claude Code run it with the
Supabase tool. On a machine with `DATABASE_URL` set, add `--apply` to save it directly.
`--no-trim` keeps the picture's own margins; `--remove` takes the logo off. The slug is
the part after `/j/` in the business's join link.
