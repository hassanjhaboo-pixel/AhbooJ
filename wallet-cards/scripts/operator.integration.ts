// Step 6 against a real database: contractors, leads, payments, commission, trials, log-outs.
// Not part of `npm test`. Writes test rows and removes them; point DATABASE_URL at a test database.
// DATABASE_URL=postgres://... node --experimental-strip-types scripts/operator.integration.ts
import assert from 'node:assert/strict'
import { db } from '../src/lib/db.ts'
import { createBusiness, extendTrial, getBusinessRow, setContractorFor } from '../src/lib/businesses.ts'
import { accountForToken, createInvite, endAllSessions, endBusinessSessions, logIn, redeemInvite, startSession } from '../src/lib/accounts.ts'
import {
  addLead, clientsOf, createContractor, extendClaim, getContractor, listLeads, nextClientNumber, recordPayout, setContractorActive, setLeadStage,
} from '../src/lib/contractors.ts'
import { moneyOverview, paymentsFor, recordPayment, removeLastPayment, today } from '../src/lib/payments.ts'
import { addMonths } from '../src/lib/commission.ts'

const sql = db()
const n = Date.now().toString().slice(-6)
let k = 0
const phone = () => `18687${100000 + ((Number(n) * 100 + ++k) % 900000)}`
const made: { businesses: string[]; contractors: string[] } = { businesses: [], contractors: [] }

try {
  // ---------- Contractors and their logins ----------
  const aPhone = phone(), bPhone = phone()
  const A = await createContractor('Andre Test', aPhone)
  const B = await createContractor('Bea Test', bPhone)
  assert.ok(A.ok && B.ok)
  made.contractors.push(A.contractorId, B.contractorId)
  assert.equal((await createContractor('Dup', aPhone)).ok, false, 'one login per number')
  assert.equal((await createContractor('Fake', '0000000')).ok, false, 'made-up number refused')

  const set = await redeemInvite(await createInvite(A.accountId), 'partner-pass-1')
  assert.ok(set.ok)
  assert.equal(set.account.role, 'contractor')
  assert.equal(set.account.contractor_id, A.contractorId)
  const aLogin = await logIn(aPhone, 'partner-pass-1')
  assert.ok(aLogin.ok)
  assert.equal((await accountForToken(aLogin.token))?.contractor_id, A.contractorId)

  // ---------- Leads: first to log it holds it for 30 days ----------
  const shop1 = phone()
  const l1 = await addLead(A.contractorId, { businessName: 'Glam One', phone: shop1, instagram: '', area: 'Arima', notes: '' })
  assert.ok(l1.ok)
  const taken = await addLead(B.contractorId, { businessName: 'Glam One again', phone: '+' + shop1, instagram: '', area: '', notes: '' })
  assert.equal(taken.ok, false)
  assert.match((taken as { error: string }).error, /Someone else is already talking to this business\. It is theirs until/)
  assert.match(((await addLead(A.contractorId, { businessName: 'x', phone: shop1, instagram: '', area: '', notes: '' })) as { error: string }).error, /already have this lead/)
  // Instagram matches too, whatever the case or @ or link.
  assert.ok((await addLead(A.contractorId, { businessName: 'Insta Shop', phone: '', instagram: '@Insta.Shop' + n, area: '', notes: '' })).ok)
  assert.equal((await addLead(B.contractorId, { businessName: 'Insta', phone: '', instagram: `https://instagram.com/insta.shop${n}/`, area: '', notes: '' })).ok, false)
  assert.equal((await addLead(B.contractorId, { businessName: 'Nothing', phone: '', instagram: '', area: '', notes: '' })).ok, false, 'needs a way to match')

  // Two contractors logging the same shop at the same moment: exactly one gets it.
  const shopRace = phone()
  const race = await Promise.all([
    addLead(A.contractorId, { businessName: 'Race', phone: shopRace, instagram: '', area: '', notes: '' }),
    addLead(B.contractorId, { businessName: 'Race', phone: shopRace, instagram: '', area: '', notes: '' }),
  ])
  assert.equal(race.filter((r) => r.ok).length, 1, 'one winner')

  // A contractor moves only their own leads, and cannot mark one signed.
  assert.equal((await setLeadStage(l1.ok ? l1.id : '', 'won', A.contractorId)).ok, false)
  assert.equal((await setLeadStage(l1.ok ? l1.id : '', 'talking', B.contractorId)).ok, false, 'not your lead')
  assert.ok((await setLeadStage(l1.ok ? l1.id : '', 'demo', A.contractorId)).ok)

  // ---------- A client signs: the held lead gives A the credit ----------
  const base = {
    kind: 'beauty', plan: 'starter', status: 'trial', stampsNeeded: '6', rewardText: 'A free set', midStamp: '', midReward: '',
    headStart: '1', bgColor: '#112233', fgColor: '#ffffff', labelColor: '#cccccc', slug: '', ownerName: 'Owner', trialDays: '60',
  }
  const c1 = await createBusiness({ ...base, name: `Glam One ${n}`, ownerPhone: shop1 })
  assert.ok(c1.ok, JSON.stringify(c1))
  made.businesses.push(c1.businessId)
  let row = await getBusinessRow(c1.businessId)
  assert.equal(row?.contractor_id, A.contractorId, 'credited from the lead')
  assert.equal(row?.monthly_fee, 300)
  const trialDays = Math.round((Date.parse(new Date(row!.trial_ends_on!).toISOString().slice(0, 10)) - Date.parse(today())) / 864e5)
  assert.ok(trialDays >= 59 && trialDays <= 61, `2 month trial, got ${trialDays}`)
  const [lead] = await sql`SELECT stage, business_id FROM leads WHERE id = ${l1.ok ? l1.id : ''}`
  assert.equal(lead.stage, 'won')
  assert.equal(lead.business_id, c1.businessId)
  // Now a client: nobody can log it as a lead.
  assert.match(((await addLead(B.contractorId, { businessName: 'x', phone: shop1, instagram: '', area: '', notes: '' })) as { error: string }).error, /already a client/)

  // Trials: extend from the end date.
  const before = row!.trial_ends_on!
  await extendTrial(c1.businessId, 7)
  row = await getBusinessRow(c1.businessId)
  assert.equal(new Date(row!.trial_ends_on!).getTime() - new Date(before).getTime(), 7 * 864e5)

  // ---------- Payments and commission ----------
  const p1 = await recordPayment(c1.businessId, { amount: '300', months: '1', method: 'bank', note: '' })
  assert.ok(p1.ok)
  assert.equal(p1.commission, 75)
  assert.equal(p1.rate, 0.25)
  assert.equal(p1.coversTo, addMonths(today(), 1))
  row = await getBusinessRow(c1.businessId)
  assert.equal(row?.status, 'active', 'a trial that pays becomes paying')
  assert.equal(row?.client_number, 1)
  assert.equal((await setContractorFor(c1.businessId, B.contractorId)).ok, false, 'fixed after paying')
  // Next payment chains on, even if paid early.
  const p2 = await recordPayment(c1.businessId, { amount: '900', months: '3', method: 'cash', note: 'early' })
  assert.ok(p2.ok)
  assert.equal(p2.coversTo, addMonths(addMonths(today(), 1), 3))
  // 12 months in all: 1 + 3 + 8, then nothing more.
  assert.ok((await recordPayment(c1.businessId, { amount: '2400', months: '8', method: 'bank', note: '' })).ok)
  const p4 = await recordPayment(c1.businessId, { amount: '300', months: '1', method: 'bank', note: '' })
  assert.ok(p4.ok)
  assert.equal(p4.commission, 0, 'commission stops after 12 paid months')
  // Removing the newest payment takes its commission with it.
  assert.ok((await removeLastPayment(c1.businessId)).ok)
  assert.equal((await paymentsFor(c1.businessId)).length, 3)
  assert.equal((await recordPayment(c1.businessId, { amount: '-5', months: '1', method: 'bank', note: '' })).ok, false)
  assert.equal((await recordPayment(c1.businessId, { amount: '300', months: '13', method: 'bank', note: '' })).ok, false)

  // Clients 2 and 3 pay at the same moment: they still get different numbers.
  const more: string[] = []
  for (let i = 2; i <= 5; i++) {
    const c = await createBusiness({ ...base, status: 'active', name: `Client ${i} ${n}`, ownerPhone: phone(), contractor: A.contractorId })
    assert.ok(c.ok)
    made.businesses.push(c.businessId)
    more.push(c.businessId)
  }
  assert.equal(await nextClientNumber(A.contractorId), 2)
  const both = await Promise.all([
    recordPayment(more[0], { amount: '300', months: '1', method: 'bank', note: '' }),
    recordPayment(more[1], { amount: '300', months: '1', method: 'bank', note: '' }),
  ])
  assert.ok(both.every((r) => r.ok))
  const nums = (await clientsOf(A.contractorId)).map((c) => c.client_number).filter(Boolean).sort()
  assert.deepEqual(nums, [1, 2, 3])
  // The 4th paying client earns 75%.
  const fourth = await recordPayment(more[2], { amount: '300', months: '1', method: 'bank', note: '' })
  assert.ok(fourth.ok)
  assert.equal(fourth.rate, 0.75)
  assert.equal(fourth.commission, 225)
  // The 5th is back to 25%.
  const fifth = await recordPayment(more[3], { amount: '300', months: '1', method: 'bank', note: '' })
  assert.ok(fifth.ok)
  assert.equal(fifth.rate, 0.25)

  // Totals: 75 + 225 (3 months) + 600 (8 months) + 75 + 75 + 225 + 75 = 1350
  let a = await getContractor(A.contractorId)
  assert.equal(a?.earned, 1350)
  assert.equal(a?.owed, 1350)
  assert.ok((await recordPayout(A.contractorId, '1000', 'bank')).ok)
  assert.equal((await recordPayout(A.contractorId, '0', '')).ok, false)
  a = await getContractor(A.contractorId)
  assert.equal(a?.owed, 350)

  // Removing a client's only payment frees their number only if nobody came after.
  assert.ok((await removeLastPayment(more[3])).ok)
  assert.equal((await getBusinessRow(more[3]))?.client_number, null)
  assert.equal(await nextClientNumber(A.contractorId), 5)

  const m = await moneyOverview()
  assert.ok(m.monthly >= 1200 && typeof m.owed === 'number')

  // ---------- Log out everywhere ----------
  const second = await startSession(A.accountId)
  assert.equal(await endAllSessions(A.accountId, second), 2, 'both other devices (password set, then login), not this one')
  assert.equal(await accountForToken(aLogin.token), null)
  assert.ok(await accountForToken(second), 'this device stays')
  const ownerTok = await startSession((await sql`SELECT id FROM accounts WHERE business_id = ${c1.businessId}`)[0].id as string)
  assert.ok((await endBusinessSessions(c1.businessId)) >= 1)
  assert.equal(await accountForToken(ownerTok), null)

  // ---------- Switching a contractor off ----------
  const held = await addLead(A.contractorId, { businessName: 'Held', phone: phone(), instagram: '', area: '', notes: '' })
  assert.ok(held.ok)
  await setContractorActive(A.contractorId, false)
  assert.equal(await accountForToken(second), null, 'logged out')
  assert.equal((await logIn(aPhone, 'partner-pass-1')).ok, false, 'cannot log in')
  const aLeads = await listLeads({ contractorId: A.contractorId })
  assert.ok(aLeads.every((l) => !l.held), 'their leads are free')
  // Their clients still earn them commission.
  assert.ok((await recordPayment(more[3], { amount: '300', months: '1', method: 'bank', note: '' })).ok)
  await setContractorActive(A.contractorId, true)
  assert.ok((await logIn(aPhone, 'partner-pass-1')).ok, 'back on')

  // Only the operator extends a hold.
  const bl = await addLead(B.contractorId, { businessName: 'Bea Shop', phone: phone(), instagram: '', area: '', notes: '' })
  assert.ok(bl.ok)
  const [{ claim_ends_at: before2 }] = await sql`SELECT claim_ends_at FROM leads WHERE id = ${bl.ok ? bl.id : ''}`
  await extendClaim(bl.ok ? bl.id : '')
  const [{ claim_ends_at: after2 }] = await sql`SELECT claim_ends_at FROM leads WHERE id = ${bl.ok ? bl.id : ''}`
  assert.equal(Math.round((new Date(after2).getTime() - new Date(before2).getTime()) / 864e5), 30)

  console.log('step 6: contractors, logins, lead holds, races, credit from leads, trials, payments, 12-month cap, 4th client 75%, payouts, log out everywhere, switch off: all OK')
} finally {
  for (const id of made.businesses) await sql`DELETE FROM businesses WHERE id = ${id}`
  for (const id of made.contractors) await sql`DELETE FROM contractors WHERE id = ${id}`
  await sql.end()
}
