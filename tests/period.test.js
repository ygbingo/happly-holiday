import test from 'node:test'
import assert from 'node:assert/strict'
import { localPeriod } from '../src/period.js'

test('local clock changes scenes at 05:00, 11:00, 17:00', () => {
  const timetable = [[0, 'night'], [4, 'night'], [5,'morning'], [10,'morning'],
    [11,'noon'],[16,'noon'],[17,'night'],[23,'night']]
  for (const [hour, expected] of timetable) {
    assert.equal(localPeriod(new Date(2026, 11, 25, hour)), expected)
  }
})
