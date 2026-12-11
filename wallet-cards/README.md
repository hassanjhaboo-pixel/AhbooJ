# Wallet Cards

Digital loyalty cards for local businesses: a customer joins from a link or QR,
gets a card on their phone, and staff stamp it at the counter. One app serves every
client business. Separate from Ahbooj OS, with its own database and its own Vercel project.

See `BUILD-PLAN.md` for the seven build steps and what each one adds.

## Set up (once)

1. **Database.** Create a new Supabase project (not the AhbooJ Desserts one) in
   East US (North Virginia), next to Vercel's default server region.
   In its SQL Editor, run `db/001_core.sql`. To try it out, also run `db/seed_demo.sql`.
2. **Connection string.** In Supabase, open Connect, choose the Transaction pooler
   (port 6543) and copy the URI. That is `DATABASE_URL`.
3. **Hosting.** In Vercel, import this repo as a new project and add `DATABASE_URL`
   (Production and Preview). The import screen only lists folders on the repo's
   default branch, so after the first deploy open Settings and set:
   - Build and Deployment, Root Directory: `wallet-cards`
   - Environments, Production, branch: the branch this app is built on
   A push to that branch then builds the app. Add `APP_URL` once the address is known.

| Variable | What it is |
|---|---|
| `DATABASE_URL` | The transaction pooler URI from step 2. Server only, never shown to browsers. |
| `APP_URL` | The site's address, e.g. `https://cards.example.com`. Used in share links. |
| `BRAND_NAME` | Optional. Shown in the browser tab on pages with no business of their own. |

## Work on it locally

```
cp .env.example .env.local   # fill in DATABASE_URL and APP_URL
npm install
npm run dev                  # http://localhost:3000/j/demo-nails
npm test                     # card rules and codes, no database needed
npm run test:db              # join and card against the database in DATABASE_URL
```

`npm run test:db` writes test customers into the `demo-nails` business. Point it
at a local or test database, not a live one.
