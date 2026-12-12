import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { todayInWarsaw } from '@/client/lib/date'
import { queryKeys } from '@/client/lib/queryKeys'

/** Dzień (Europe/Warsaw); po zmianie doby odświeża dane „Dziś” i nawyków. */
export function useCurrentDay(): string {
  const qc = useQueryClient()
  const [day, setDay] = useState(() => todayInWarsaw())
  const dayRef = useRef(day)
  useEffect(() => {
    const check = () => {
      const now = todayInWarsaw()
      if (dayRef.current === now) return
      dayRef.current = now
      setDay(now)
      void qc.invalidateQueries({ queryKey: queryKeys.today })
      void qc.invalidateQueries({ queryKey: queryKeys.habits })
      void qc.invalidateQueries({ queryKey: queryKeys.tasks })
    }
    const id = window.setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', check)
    }
  }, [qc])
  return day
}
