import assert from 'node:assert/strict'
import { nightCounts, weekPattern, treatmentOf, calmPhase, canStepUp, applyCheckIn } from '../utils/rekod-schedule.js'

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

console.log(`rekod audit 2026-12-02: ${checked} gentle plans checked`)
