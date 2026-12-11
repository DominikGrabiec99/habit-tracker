import { Progress } from '@/client/components/atoms/Progress'

export function SetupProgress({ step }: { step: 1 | 2 }) {
  return (
    <div>
      <Progress
        aria-label="Postęp konfiguracji"
        value={step}
        max={2}
        aria-valuetext={`Krok ${step} z 2`}
      />
      {/* Wartość paska jest już odczytywana przez aria-valuetext, więc podpis ukrywamy przed czytnikami. */}
      <p aria-hidden="true" className="mt-2 text-[13px] text-muted-foreground">
        {step === 1 ? 'Krok 1 z 2 · tylko przy pierwszym uruchomieniu' : 'Krok 2 z 2'}
      </p>
    </div>
  )
}
