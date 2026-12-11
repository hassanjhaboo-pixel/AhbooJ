# Security

What protects this app, how it was tested, and the few settings only the account
holder can change. Re-run the checks after any change to logins, the counter or uploads:
`npm run test:security` (with `DATABASE_URL` pointing at a test database).

## Tested by attacking it (December 2026, on a local copy)

| Attack | Result |
|---|---|
| Replay an operator-only action with an owner's login, and with no login | Refused, nothing changed |
| Send an operator action from another website using the operator's own cookie | Refused by the Next.js origin check |
| A customer named `<img src=x onerror=alert(1)>` shown on the owner's list | Shown as text, no script ran |
| SQL injection | Every query is parameterised; the two raw fragments take fixed values only |
| Guess a card link, invite link or counter link | 192 to 256 random bits; not guessable |
| Join with someone else's number to get their card | Refused without revealing the link |
| **Guess the counter PIN from anywhere, or lock real staff out with 5 wrong tries** | **Was possible. Fixed: counters must be paired** |
| **Try one password on many numbers (spraying)** | **Was not slowed at all. Fixed: 20 tries per address per 15 minutes** |
| **Lock an owner out by guessing at their number** | **Was possible. Fixed: the guesser locks only themselves** |
| **Health check showed the database server and user name to anyone** | **Fixed: strangers only see ok / not ok** |
| **No Content-Security-Policy, HSTS or Permissions-Policy headers** | **Fixed** |
| **Uploaded logos stored exactly as sent (hidden photo location, crafted files)** | **Fixed: every upload is decoded and redrawn** |

Dependencies: `npm audit` found 0 known vulnerabilities. Next.js 16.5.1 includes the
fix for CVE-2026-27978 (Server Actions CSRF with a `null` origin, fixed in 16.1.7).
Supabase's security advisor reports only "RLS on with no policies", which is intended:
the browser API can read nothing, and the app reaches the data from the server.

## How it is protected

- **Logins.** Passwords and PINs are hashed with scrypt; a wrong number takes as long as a
  wrong password. Sessions and links are stored only as SHA-256 hashes. Cookies are
  `HttpOnly`, `Secure`, `SameSite=Lax` and, when live, `__Host-` prefixed.
- **Lockouts.** Per number per address: 5 wrong tries, 15 minutes. Per number from
  anywhere: 20 per hour. Per address across all numbers: 20 per 15 minutes.
- **Counter screens.** The PIN pad only opens on a phone or tablet paired with a one-time,
  30-minute link from the owner's dashboard or the console. A staff cookie copied to
  another device does nothing. "Remove all counter screens" unpairs everything.
- **Every server action** checks the login again on the server and takes the business from
  the login, never from the form.
- **Headers.** CSP with a fresh nonce per page (scripts only from this app), HSTS for 2 years,
  no framing, camera only for the scanner, no `X-Powered-By`.
- **Database.** Row level security on every table and no grants to Supabase's browser roles.
- **Uploads.** Only PNG, JPG and WebP, redrawn at 512 px or less with all metadata dropped;
  files over 25 megapixels are refused before decoding.

## Settings only you can change

1. **Turn on two-step login** on the GitHub, Vercel and Supabase accounts. Whoever gets into
   one of those gets everything, whatever the app does.
2. **Vercel: delete `OPERATOR_SETUP_CODE`** now that the operator login exists.
3. **Vercel: Deployment Protection** on (Settings, Deployment Protection, Standard). It keeps
   preview builds of other branches private.
4. **Supabase: backups.** The free plan keeps no point-in-time backups. Before real customers
   depend on it, move to Pro (daily backups, 7 days kept) or export regularly.
5. **Use a password manager** for the operator login: it can see every client.

## Known limits, accepted for now

- Phone numbers are checked for shape, not ownership. Proving ownership needs a code sent by
  SMS or WhatsApp, which costs per message.
- The app connects to the database as its owner role. A narrower role would limit the damage
  of a future bug; worth doing when there is a second developer.
- Styles allow inline `style` attributes (card colours need them). Styles cannot run code.

## Google Wallet

- The Google key lives only in Vercel's settings, never in the code. It can only manage this
  issuer's passes; if it leaks, delete it in Google Cloud and make a new one.
- The save link names the pass only (its id and class). Names and stamps travel from our
  server to Google directly, never through the link.
- "Add to Google Wallet" needs the card link, the same key as the card page, and is limited to
  30 tries an hour per address.
- Updates run after the counter has its answer, so a slow or broken Google never holds up a stamp.
