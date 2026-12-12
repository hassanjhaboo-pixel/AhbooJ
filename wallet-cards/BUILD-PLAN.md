# Build plan

Seven steps. Each one ships something usable on its own, and Apple and Google
Wallet come last because they need paid developer accounts and rest on everything before them.

| Step | What it adds | Status |
|---|---|---|
| 1. Foundations | Database tables, the card rules (stamps, halfway reward, levels), server-only data access | Done |
| 2. Join and web card | `/j/<business>` join page, `/c/<token>` card with QR, share link, business info | Done |
| 3. Logins and counter | Operator and owner logins, staff PINs, camera scan of the card QR, stamp, redeem, undo, find by name or phone, staff notes, referral and surprise stamps, first operator console and owner page | Done |
| 4. Owner dashboard | Due back and gone quiet lists, customer list with search, card setup (colours, rewards, perks, timings, back of card) with a live preview and contrast note, home page with a 30-day visits chart and a setup checklist, printable QR poster | Done |
| 5. Messages | Aftercare, follow-up, rebook and win-back messages as WhatsApp click-to-send from the owner's lists and the counter, owner-editable wording, sent log, messages on/off per customer | Done |
| 6. Operator console | Clients with money standing and a needs-you list, plans and prices, 1 or 2 month trials, payments with paid-until dates, contractors with their own partner page, leads held 30 days, commission and payouts, log out everywhere | Done |
| After 6 | Extra services sold under the same name: a one-page mini website per client first, then more | Next |
| 7. Apple and Google Wallet | Signed Apple passes and Google Wallet objects that update when the card changes | Google done, Apple waiting on an account |
| Perks | Birthdays, anniversaries, streaks, welcome back, second visit bonus, partner perk, packages, credit, offers with operator suggestions, a guide note on every dashboard panel | Done |

## Decisions so far

- **Own database, server only.** Every table is closed to Supabase's browser keys.
  Pages read and write through server code with `DATABASE_URL`, so one place decides
  who sees what.
- **Card events, not a counter.** Each stamp, reward and undo is a row in `card_events`.
  The `customer_state` view adds them up. Undo is a `void` row, so nothing is ever erased
  and every change can be traced.
- **Two codes per customer.** The card link holds a long secret token. The QR holds a
  short scan code that only lets staff stamp, so a photo of someone's QR does not open their card.
- **Joining with a number that already has a card does not reveal it.** The customer is
  told to ask at the counter, where staff can resend the link (step 3).
- **Owner-typed links are only shown if they are plain `https://` links.**
- **The app's own logins, no email.** No Supabase Auth and no email service. The
  operator makes one-time login links and sends them on WhatsApp. One login per
  WhatsApp number across the whole app, so an owner with two shops needs two numbers for now.
- **Staff use a PIN, not an account.** The owner adds and removes them. Removing one
  ends their counter login straight away.
- **Due back and gone quiet come from two numbers per business.** Due back after
  `rebook_days` (default 21) since the last visit, gone quiet after `lapsed_days`
  (default 60). Someone who joined but never came counts from the day they joined.
- **Card colours warn, they do not block.** The form shows the contrast live and says
  when it is under 4.5:1 (WCAG AA), and the save message repeats it, but the owner can
  still save. Blocking caused too much pushback; a hard-to-read card is their call.
  Brand colours on the owner's own pages fall back to dark text when the colour is too faint.
- **Owners edit their card, not their plan.** Levels are switched on by the operator.
- **Messages are click-to-send, not sent by the app.** A button opens WhatsApp on the
  owner's or shop's phone with the message typed in; they can change it, then press send.
  No WhatsApp Business API, so no per-message fees and no template approval. The app logs
  the tap, not the send, because it cannot see what happens inside WhatsApp.
- **Only customers who said yes get send buttons.** The yes is the tick box on the join
  form. Staff switch it off when someone asks to stop.
- **A line with a missing detail is left out of a message.** So one template works for
  customers with or without a saved usual, and businesses with or without a booking link.
- **Contractor commission: 25% of a client's payments for their first 12 paid months,
  and 75% on every fourth client a contractor brings in** (the 4th, 8th, 12th and so on).
  No territories; a lead is held for the contractor who logged it for 30 days.
  Clients are numbered in the order they first pay, and the rate is saved on the client at that
  payment, so a later rule change does not rewrite past earnings. Each payment saves the
  commission it earned. A switched-off contractor keeps earning on clients they brought in.
- **Leads are matched by WhatsApp number or Instagram.** The first to log one holds it for
  30 days; others are told it is taken and until when, not by whom. Only the operator can
  hold one longer. Adding a client whose owner's number matches a held lead credits that
  contractor and marks the lead signed.
- **Payments are recorded by hand.** Each covers whole months, starting where the last one
  ended, so paid-until is always worked out from the payments. Only the newest payment can be
  removed. A trial that pays becomes a paying client. Trials do not lock themselves when
  they end; the console flags them and the operator decides.
- **Contractors see their own leads, clients and money only.** Never another contractor's
  work, and never a client's customers.
- **The counter and the owner's list search as you type.** Recent customers show before
  anything is typed; part of a name or the last 4 digits is enough.
- **The card updates itself.** An open card checks for changes every 5 seconds while
  it is on screen, and new stamps press in with a short animation.
- **One stamp per 10 seconds per card.** A double tap at the counter adds one stamp, not two.
- **Phone numbers must look real.** Local 7 digit numbers become +1 868. Numbers that
  are one digit repeated or a straight run (0000000, 1234567) are refused, and so are
  North American numbers whose area code or exchange starts with 0 or 1. This stops
  junk, not lies: proving a number belongs to the person needs a code sent to it,
  which costs per message, so it is left for later.
- **At most 40 cards an hour from one connection.** Stops someone filling a shop's
  list with made-up customers.
- **The operator sees how a client uses it, not who their customers are.** Counts only:
  last stamp, visits, new members, rewards, messages, owner's last login.
- **Undo is for the last action, within 30 minutes.** It takes back everything that
  one tap did, including a friend bonus paid to the person who referred them.
- **Logos are uploaded, not linked.** The owner or the operator picks a picture on the
  card setup page. The browser trims the empty space around the mark, makes it a 512px
  square on the card colour and shrinks it under 400KB before sending, so a phone photo
  works. Only PNG, JPG and WebP are taken (checked by the file's first bytes, not its
  name), never SVG, because an SVG can carry script. Logos live in the database and are
  served from /logo/<business id>; a new upload changes the address, so phones never
  show an old one. A link to a logo online still works when nothing is uploaded.
- **Counters must be paired.** Staff PINs only work on a device the owner approved with a
  one-time link, so nobody elsewhere can guess PINs or lock the shop out. Security review
  and fixes are written up in SECURITY.md.
- **Plans grow into a toolkit.** Starter and Founding: the loyalty card. Plus: card with
  levels and a business page. Pro: all that plus online booking. The page and booking are
  built in, not a separate product, so one login, one bill and one link per client.
- **Booking asks, the owner answers.** By default a booking is a request the owner confirms
  on WhatsApp, because most shops here already run their diary in WhatsApp. Owners can turn
  on instant confirming. Deposits are a note plus their own payment link for now.
- **Thank-you messages ask for a Google review** when the owner has added their review link,
  since review count drives Maps ranking.

- **Perks are bonus stamps and treats in the same ledger.** Streak, welcome back, second
  visit and offer stamps are extra rows in the same tap's batch, so one undo takes them all back.
  Birthday and offer treats are rows too, which is how "once a year" and results are counted.
- **No fake urgency.** Every deadline the customer sees is real: the end of their birthday
  month, the streak date, an offer's end date. No countdown timers, no "only 3 left" unless
  it is true. The FTC's 2022 dark patterns report treats fake timers and false scarcity as deceptive.
- **An offer's audience only picks who gets the message.** Anyone who walks in during the
  offer gets it, so staff never have to say no at the counter.
- **The operator suggests, the owner decides.** Operator offers wait as suggestions until the
  owner taps yes, and the operator only ever sees counts, never names.
- **Packages and credit are tracked, not taken.** The app records sales and use; money is
  still collected in the shop. Separate ledger (`balance_events`) from stamps.
- **Customers can add their own birthday once.** Changing it needs staff, so nobody resets
  it to get a second treat.

- **Change logs compare setups, not code paths.** A client's whole setup is read into label and
  value pairs and compared with the last copy kept, so any new setting is logged as long as it is
  in the snapshot (`src/lib/changelog.ts`). Before each save the same check runs as "outside the
  app", so a change made in the database is never credited to the next person who saves. Logging
  never blocks a save. Stamps, bookings and customers are activity, not setup, and are not logged.
- **Release notes are written by hand** in `src/lib/releases.ts`, one entry per release, next to an
  automatic list of the versions Vercel put live.

## Still to decide

- Pro price (the app uses TT$550 until decided).
- Apple Wallet passes (Google Wallet is built; Apple needs a paid Apple developer account
  and a signing certificate).
- Brand name for the wider business.

- Whether to offer a WhatsApp code check on joining (costs per message).
- Plus price: TT$400 or 450 (the app uses 400 until decided; each client's price can be changed).
- Online payments (cards, WiPay or similar) instead of recording each payment by hand.
- Points cards (spend-based) as an alternative to stamps; memberships (monthly fee for a set
  of visits); the iPhone near-the-shop prompt and event tickets, which need Apple Wallet.
