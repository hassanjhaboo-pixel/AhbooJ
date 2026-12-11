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
| 6. Operator console | Clients, plans, trials, contractors and their commission, leads, payments, a usage panel per client | Next (usage panel done) |
| After 6 | Extra services sold under the same name: a one-page mini website per client first, then more | |
| 7. Apple and Google Wallet | Signed Apple passes and Google Wallet objects that update when the card changes | |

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

## Still to decide

- Whether to offer a WhatsApp code check on joining (costs per message).
