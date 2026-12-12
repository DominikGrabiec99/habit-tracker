import { useState } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/client/components/atoms/ToggleGroup'
import { Card, CardDescription, CardTitle } from '@/client/components/molecules/Card'
import { isThemePreference, readThemePreference, saveThemePreference, THEME_LABELS, type ThemePreference } from '@/client/lib/theme'

const ORDER: ThemePreference[] = ['light', 'dark', 'system']

/** Ustawienia → „Motyw”: Jasny / Ciemny / Systemowy (zapis w localStorage, bez serwera). */
export function ThemeSection() {
  const [preference, setPreference] = useState<ThemePreference>(readThemePreference)
  return (
    <Card asChild>
      <section aria-labelledby="theme-heading">
        <CardTitle id="theme-heading">Motyw</CardTitle>
        <ToggleGroup
          type="single"
          value={preference}
          aria-label="Motyw aplikacji"
          onValueChange={(value) => {
            if (!isThemePreference(value)) return
            setPreference(value)
            saveThemePreference(value)
          }}
        >
          {ORDER.map((value) => (
            <ToggleGroupItem key={value} value={value}>
              {THEME_LABELS[value]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <CardDescription>„Systemowy” podąża za ustawieniem telefonu. Wybór zapisuje się na tym urządzeniu.</CardDescription>
      </section>
    </Card>
  )
}
