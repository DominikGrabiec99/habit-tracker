import { createFileRoute } from '@tanstack/react-router'
import { EmptyState } from '@/client/components/organisms/EmptyState'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'
import { formatDayLongPl, todayInWarsaw } from '@/client/lib/date'

export const Route = createFileRoute('/_app/today')({
  component: TodayPage,
})

function TodayPage() {
  return (
    <>
      <ScreenHeader title="Dziś" subtitle={formatDayLongPl(todayInWarsaw())} />
      <EmptyState title="Nic na dziś" description="Nawyki i zadania na dziś pojawią się tutaj, gdy dodamy je w kolejnych etapach." />
    </>
  )
}
