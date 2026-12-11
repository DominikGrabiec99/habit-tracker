export function SetupProgress({ step }: { step: 1 | 2 }) {
  return (
    <div>
      <div
        role="progressbar"
        aria-label="Postęp konfiguracji"
        aria-valuemin={1}
        aria-valuemax={2}
        aria-valuenow={step}
        aria-valuetext={`Krok ${step} z 2`}
        className="flex gap-1.5"
      >
        {[1, 2].map((n) => (
          <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= step ? 'bg-accent' : 'bg-border'}`} />
        ))}
      </div>
      {/* Wartość paska jest już odczytywana przez aria-valuetext, więc podpis ukrywamy przed czytnikami. */}
      <p aria-hidden="true" className="mt-2 text-[13px] text-text-muted">
        {step === 1 ? 'Krok 1 z 2 · tylko przy pierwszym uruchomieniu' : 'Krok 2 z 2'}
      </p>
    </div>
  )
}
