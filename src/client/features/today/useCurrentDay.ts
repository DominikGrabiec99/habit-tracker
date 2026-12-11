import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { todayInWarsaw } from '@/client/lib/date'
import { queryKeys } from '@/client/lib/queryKeys'

/** Dzień (Europe/Warsaw); po zmianie doby odświeża dane „Dziś” i nawyków. */
export function useCurrentDay(): string {
  const qc = useQueryClient()
  const [day, setDay] = useState(() => todayInWarsaw())
  useEffect(() => {
    const check = () => {
      const now = todayInWarsaw()
      setDay((previous) => {
        if (previous !== now) {
          void qc.invalidateQueries({ queryKey: queryKeys.today })
          void qc.invalidateQueries({ queryKey: queryKeys.habits })
        }
        return now
      })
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
