import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addDays, freeSlots, hhmmLabel, isYmd, localYmd, timeLabel, weekdayOf, zonedTime } from '../src/lib/booktime.ts'

const TT = 'America/Port_of_Spain'

test('local times in Trinidad are 4 hours behind UTC', () => {
  assert.equal(zonedTime('2027-01-14', 9 * 60, TT).toISOString(), '2027-01-14T13:00:00.000Z')
  assert.equal(zonedTime('2027-01-14', 22 * 60, TT).toISOString(), '2027-01-15T02:00:00.000Z')
  assert.equal(localYmd(new Date('2027-01-15T02:00:00Z'), TT), '2027-01-14', '10pm local is still the 14th')
  assert.equal(timeLabel(new Date('2027-01-14T18:30:00Z'), TT), '2:30pm')
  assert.equal(hhmmLabel(9 * 60), '9:00am')
})

test('a zone with daylight saving stays right on both sides of the change', () => {
  assert.equal(zonedTime('2027-01-14', 9 * 60, 'America/New_York').toISOString(), '2027-01-14T14:00:00.000Z')
  assert.equal(zonedTime('2027-07-14', 9 * 60, 'America/New_York').toISOString(), '2027-07-14T13:00:00.000Z')
})

test('dates', () => {
  assert.equal(addDays('2027-02-27', 2), '2027-03-01')
  assert.equal(weekdayOf('2027-01-14'), 4, 'Thursday')
  assert.ok(isYmd('2027-01-14'))
  assert.ok(!isYmd('2027-13-01') && !isYmd('2027-01-14; drop table') && !isYmd(''))
})

test('free slots respect hours, notice, length and capacity', () => {
  const day = '2027-01-14'
  const base = { ymd: day, hours: { opens: 9 * 60, closes: 12 * 60 }, step: 30, minutes: 60, leadHours: 2, capacity: 1, busy: [], tz: TT }
  const early = new Date('2027-01-13T12:00:00Z')
  const all = freeSlots({ ...base, now: early }).map((d) => timeLabel(d, TT))
  assert.deepEqual(all, ['9:00am', '9:30am', '10:00am', '10:30am', '11:00am'], 'an hour-long service cannot start at 11:30 when closing at noon')

  const at10local = new Date('2027-01-14T14:00:00Z')
  assert.deepEqual(freeSlots({ ...base, now: at10local }).map((d) => timeLabel(d, TT)), [], 'needs 2 hours notice')

  const busy = [{ start: zonedTime(day, 10 * 60, TT), end: zonedTime(day, 11 * 60, TT) }]
  assert.deepEqual(freeSlots({ ...base, now: early, busy }).map((d) => timeLabel(d, TT)), ['9:00am', '11:00am'])
  assert.equal(freeSlots({ ...base, now: early, busy, capacity: 2 }).length, 5, 'two chairs: the booking does not block')
  assert.deepEqual(freeSlots({ ...base, now: early, hours: null }), [], 'closed')
})
