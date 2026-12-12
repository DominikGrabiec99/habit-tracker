import { useEffect, useState } from 'react'
import { nowTimeInWarsaw, todayInWarsaw } from '@/client/lib/date'

/** Bieżący dzień i godzina (Europe/Warsaw), odświeżane co 30 s — do linii „teraz”. */
export function useNowTime(): { day: string; time: string } {
  const read = () => ({ day: todayInWarsaw(), time: nowTimeInWarsaw() })
  const [now, setNow] = useState(read)
  useEffect(() => {
    const id = window.setInterval(() => setNow(read()), 30_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}
