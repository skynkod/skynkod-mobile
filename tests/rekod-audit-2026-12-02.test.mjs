import assert from 'node:assert/strict'
import { nightCounts, weekPattern, treatmentOf, calmPhase, canStepUp, applyCheckIn, freeToFinish, pausePlan, resumePlan, weekOf, checkInDue, SKIPPED_HOLD } from '../utils/rekod-schedule.js'

// Rekod audit 2026-12-02, point 1: calm with hydration never gets retinol or acids,
// in the plan, after an extension, or in maintenance.
const startedWeeksAgo = w => new Date(Date.now() - (w - 1) * 7 * 864e5 - 3600e3).toISOString()
let checked = 0
for (const goals of [['calm'], ['calm', 'hydration'], ['hydration', 'calm'], ['hydration']])
  for (const experience of ['none', 'some', 'used']) for (const level of [0, 1, 2, 3]) for (const week of [1, 3, 5, 9, 14, 20])
    for (const maintenance of [false, true]) for (const maintenanceMode of ['gentle', 'asis', 'simple']) for (const extraWeeks of [0, 4]) {
      const plan = { goal: goals[0], goals, experience, level, sensitive: false, startedAt: startedWeeksAgo(week), maintenance, maintenanceMode, extraWeeks }
      const tag = JSON.stringify({ goals, experience, level, week, maintenance, maintenanceMode, extraWeeks })
      const c = nightCounts(plan)
      assert.equal(c.ex, 0, `acids on a gentle plan ${tag}`)
      if (c.ret) assert.ok(treatmentOf(plan) !== 'retinol', `retinol on a gentle plan ${tag}`)
      if (goals.includes('calm')) assert.ok(calmPhase(plan), `calm phase ended ${tag}`)
      assert.ok(!weekPattern(plan).includes('exfoliation'), tag)
      checked++
    }

// Calm with a stronger goal still moves on after 4 weeks.
const mixed = { goal: 'calm', goals: ['calm', 'clear'], experience: 'some', level: 2, startedAt: startedWeeksAgo(6) }
assert.equal(calmPhase(mixed), false)
assert.equal(treatmentOf(mixed), 'retinol')

// Point 15: "All good" only promises more when the level can still go up.
assert.equal(canStepUp({ experience: 'none', level: 0 }), true)
assert.equal(canStepUp({ experience: 'none', level: 2 }), false)
assert.equal(canStepUp({ experience: 'used', level: 2 }), true)
assert.equal(canStepUp({ experience: 'used', level: 3 }), false)
assert.equal(canStepUp({ experience: 'none', level: 0, maintenance: true }), false)
// And it agrees with what a check-in really does.
for (const experience of ['none', 'some', 'used']) for (const level of [0, 1, 2, 3]) for (const maintenance of [false, true]) {
  const plan = { goal: 'clear', goals: ['clear'], experience, level, levelSince: 1, maintenance, startedAt: startedWeeksAgo(5) }
  const raised = applyCheckIn(plan, 'good').level > level
  if (raised) assert.ok(canStepUp(plan), JSON.stringify(plan))
  if (!canStepUp(plan)) assert.equal(raised, false, JSON.stringify(plan))
}

// Point 19: a programme begun before the paywall runs free to its planned end.
const PAYWALL = '2027-02-17T00:00:00Z'
const before = { goal: 'clear', goals: ['clear'], startedAt: '2027-01-10T08:00:00Z' }
assert.equal(freeToFinish(before, PAYWALL, new Date('2027-03-20T08:00:00Z')), true)
assert.equal(freeToFinish(before, PAYWALL, new Date('2027-04-10T08:00:00Z')), false)
assert.equal(freeToFinish({ ...before, extraWeeks: 4 }, PAYWALL, new Date('2027-04-10T08:00:00Z')), false, 'an extension is not free')
assert.equal(freeToFinish({ ...before, startedAt: '2027-02-20T08:00:00Z' }, PAYWALL, new Date('2027-03-01T08:00:00Z')), false)
assert.equal(freeToFinish(null, PAYWALL), false)

// Point 20: a pause holds the week, gives gentle nights only, no check-in; resuming picks up where it stopped.
const running = { goal: 'clear', goals: ['clear'], experience: 'used', level: 3, levelSince: 1, startedAt: '2026-11-01T08:00:00Z', checkins: [{ week: 2, answer: 'good', at: '2026-11-09T08:00:00Z' }] }
const pausedAt = new Date('2026-11-20T08:00:00Z')
const paused = pausePlan(running, pausedAt)
const later = new Date('2026-12-10T08:00:00Z')
assert.equal(weekOf(paused, later), weekOf(running, pausedAt))
assert.deepEqual(nightCounts(paused, later), { ex: 0, ret: 0, rep: 0, reset: 7 })
assert.ok(weekPattern(paused).every(n => n === 'reset'))
assert.equal(checkInDue(paused, later), false)
const back = resumePlan(paused, later)
assert.equal(back.pausedAt, null)
assert.equal(weekOf(back, later), weekOf(running, pausedAt))
assert.equal(Date.parse(back.checkins[0].at) - Date.parse(running.checkins[0].at), later - pausedAt)

// Point 25: more than half of the evenings skipped, "All good" keeps the pace.
assert.equal(SKIPPED_HOLD(3), true)
assert.equal(SKIPPED_HOLD(4), false)
assert.equal(SKIPPED_HOLD(null), false, 'unknown never holds back')
const ready = { goal: 'clear', goals: ['clear'], experience: 'used', level: 1, levelSince: 1, startedAt: startedWeeksAgo(4) }
assert.equal(applyCheckIn(ready, 'good', new Date(), { eveningsDone: 2 }).level, 1)
assert.equal(applyCheckIn(ready, 'good', new Date(), { eveningsDone: 6 }).level, 2)

console.log(`rekod audit 2026-12-02: ${checked} gentle plans checked`)
