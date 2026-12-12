import { Input } from '@/client/components/atoms/Input'
import { Label } from '@/client/components/atoms/Label'
import { Switch } from '@/client/components/atoms/Switch'
import type { NotificationSettings } from '@/shared/notifications'

type TimedKey = 'morning' | 'evening' | 'weekly'

const TIMED: { key: TimedKey; label: string; hint: string }[] = [
  { key: 'morning', label: 'Poranny plan', hint: 'Ile zadań masz na dziś.' },
  { key: 'evening', label: 'Wieczorne podsumowanie', hint: 'Przypomnienie o podsumowaniu dnia.' },
  { key: 'weekly', label: 'Niedzielny przegląd', hint: 'Co niedzielę, o wybranej godzinie.' },
]

/** Przełączniki czterech typów powiadomień z godzinami (czas Warszawy). */
export function NotificationPrefs({ value, onChange }: { value: NotificationSettings; onChange: (next: NotificationSettings) => void }) {
  return (
    <div className="flex flex-col divide-y divide-line">
      {TIMED.map(({ key, label, hint }) => {
        const slot = value[key]
        return (
          <div key={key} className="flex flex-col gap-2 py-3 first:pt-0">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <div className="min-w-0">
                <Label htmlFor={`notif-${key}`}>{label}</Label>
                <p className="text-sm text-muted-foreground">{hint}</p>
              </div>
              <Switch id={`notif-${key}`} checked={slot.enabled} onCheckedChange={(enabled) => onChange({ ...value, [key]: { ...slot, enabled } })} />
            </div>
            {slot.enabled ? (
              <div className="flex items-center gap-3">
                <Label htmlFor={`notif-${key}-time`} className="text-sm text-muted-foreground">
                  Godzina
                </Label>
                <Input
                  id={`notif-${key}-time`}
                  type="time"
                  value={slot.time}
                  className="w-32"
                  aria-label={`Godzina: ${label}`}
                  onChange={(e) => {
                    if (e.target.value) onChange({ ...value, [key]: { ...slot, time: e.target.value } })
                  }}
                />
              </div>
            ) : null}
          </div>
        )
      })}
      <div className="flex min-h-11 items-center justify-between gap-3 py-3 last:pb-0">
        <div className="min-w-0">
          <Label htmlFor="notif-habits">Przypomnienia nawyków</Label>
          <p className="text-sm text-muted-foreground">O godzinie ustawionej przy nawyku, jeśli nie jest jeszcze odhaczony.</p>
        </div>
        <Switch id="notif-habits" checked={value.habits.enabled} onCheckedChange={(enabled) => onChange({ ...value, habits: { enabled } })} />
      </div>
    </div>
  )
}
