import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '@/db/client'
import { goalsInPeriodQuery } from '@/db/queries/goals'
import { resetDb } from '../setup/helpers'

/**
 * Lista celów liczy postęp w SQL (`fractionSql` rozwijane dla 2 poziomów celów podrzędnych). Test pilnuje, że przy
 * ok. 50 celach miesiąca z celami tygodnia i dnia każde podzapytanie idzie po indeksie (brak `SCAN` tabel)
 * i że liczba odczytanych wierszy zostaje mała (limit odczytów D1 na darmowym planie).
 */
describe('goals list query plan', () => {
  beforeEach(resetDb)

  it('uses only index/PK lookups and reads a bounded number of rows for 50 goals with children', async () => {
    const now = '2026-12-01T00:00:00.000Z'
    const ins = env.DB.prepare(
      "INSERT INTO goals (title, period, period_start, parent_id, target_value, source, status, created_at, updated_at) VALUES (?,?,?,?,NULL,'manual','todo',?,?)",
    )
    await env.DB.batch(Array.from({ length: 50 }, (_, i) => ins.bind(`m${i}`, 'month', '2026-12-01', null, now, now)))
    const weekStarts = ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21']
    const weekStmts = []
    for (let parent = 1; parent <= 50; parent++) for (const w of weekStarts) weekStmts.push(ins.bind('w', 'week', w, parent, now, now))
    for (let k = 0; k < weekStmts.length; k += 50) await env.DB.batch(weekStmts.slice(k, k + 50))
    const weeks = (await env.DB.prepare("SELECT id FROM goals WHERE period = 'week'").all<{ id: number }>()).results
    const dayStmts = weeks.flatMap((w) => [1, 2, 3].map((d) => ins.bind('d', 'day', `2026-12-0${d}`, w.id, now, now)))
    for (let k = 0; k < dayStmts.length; k += 50) await env.DB.batch(dayStmts.slice(k, k + 50))

    const { sql, params } = goalsInPeriodQuery(getDb(env.DB), 'month', '2026-12-01').toSQL()
    const plan = (await env.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`).bind(...params).all<{ detail: string }>()).results.map((r) => r.detail)
    expect(plan.filter((d) => /^SCAN /.test(d))).toEqual([])
    expect(plan.some((d) => d.includes('goals_period_start_idx'))).toBe(true)

    const run = await env.DB.prepare(sql).bind(...params).all()
    expect(run.results).toHaveLength(50)
    expect(run.meta.rows_read).toBeLessThan(3000)
  })
})
