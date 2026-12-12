// What changed in the app, in plain words, newest first. Shown on the console's
// System changes page next to the list of deploys.
//
// Add an entry here with every change that goes live: the date, a short title,
// what an owner, a customer or you will notice, and any database file that has
// to be run first. Keep it in the same plain language as the rest of the app.

export type Release = { date: string; title: string; changes: string[]; database?: string }

export const RELEASES: Release[] = [
  {
    date: '2026-12-12',
    title: 'Change logs in the console',
    changes: [
      'Every change to a client’s setup is written down with who made it and when: you, the owner, a counter screen, or a change made outside the app.',
      'Each client page shows what they use out of what their plan gives them, with the date each part last changed. It updates live.',
      'New Changes page: the client change log, plus this list of system changes and every version that has gone live.',
    ],
    database: 'db/012_change_log.sql',
  },
  {
    date: '2026-12-12',
    title: 'Birthdays, streaks, offers, packages and credit',
    changes: [
      'Extra perks on the card: birthday treat, card anniversary, streak bonus, welcome back bonus, second visit bonus, partner perk.',
      'Offers with real end dates, from ideas for quiet days, win-back and T&T holidays. You can suggest one; the owner approves.',
      'Packages and prepaid credit sold and ticked off at the counter.',
      'A “How this helps” note on every dashboard panel.',
    ],
    database: 'db/011_perks.sql',
  },
  {
    date: '2026-12-11',
    title: 'Client profile and brand kit',
    changes: ['One page per client for their page details, your private notes and up to 30 brand pictures.'],
    database: 'db/010_client_profile.sql',
  },
  {
    date: '2026-12-11',
    title: 'Google Wallet',
    changes: ['Customers can add their card to Google Wallet. The pass updates by itself after every stamp or card change.'],
    database: 'db/009_google_wallet.sql',
  },
  {
    date: '2026-12-11',
    title: 'Business page, online booking and the Pro plan',
    changes: ['Plus clients get a business page; Pro adds online booking with WhatsApp confirmations.'],
    database: 'db/008_page_and_booking.sql',
  },
  {
    date: '2026-12-11',
    title: 'Security review',
    changes: ['Counter screens must be paired before PINs work, fairer lockouts, a content security policy and cleaned uploads.'],
    database: 'db/007_counter_devices.sql',
  },
  {
    date: '2026-12-11',
    title: 'Logos',
    changes: ['Owners and you can upload a logo; it is tidied and resized in the browser. A logo can also be set from the command line.'],
    database: 'db/006_logos.sql',
  },
  {
    date: '2026-12-11',
    title: 'Operator console',
    changes: ['Clients with money standing, trials, payments, contractors with their own page, leads held 30 days, commission and payouts.'],
    database: 'db/005_operator.sql',
  },
  {
    date: '2026-12-11',
    title: 'Live card, live search and the owner redesign',
    changes: ['Cards update by themselves, stamps press in, the counter and owner lists search as you type.'],
    database: 'db/004_speed_and_followup.sql',
  },
  {
    date: '2026-12-11',
    title: 'WhatsApp messages',
    changes: ['Aftercare, follow-up, rebook and win-back messages as tap-to-send WhatsApp, with wording the owner can change.'],
    database: 'db/003_messages.sql',
  },
  {
    date: '2026-12-11',
    title: 'Owner dashboard and card setup',
    changes: ['Due back and gone quiet lists, customer search, card setup with a live preview, a visits chart and a QR poster.'],
  },
  {
    date: '2026-12-11',
    title: 'Logins, staff PINs and the counter',
    changes: ['Operator and owner logins, staff PINs, scan to stamp, redeem, undo, referral and surprise stamps.'],
    database: 'db/002_accounts.sql',
  },
  {
    date: '2026-12-10',
    title: 'First version: join page and web card',
    changes: ['Customers join from a link or QR and get a stamp card on their phone.'],
    database: 'db/001_core.sql',
  },
]
