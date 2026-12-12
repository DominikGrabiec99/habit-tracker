/**
 * Kolory wykresów (tokeny z makiet). Makieta używa #E0864A dla słupków poniżej średniej — na białym tle
 * ma kontrast ~2,6:1 (< 3:1 wymagane dla elementów graficznych), dlatego stosujemy `warning` #B54708 (~5,9:1);
 * dodatkowo słupek ma kreskowanie, więc kolor nie jest jedynym nośnikiem informacji.
 */
export const CHART_COLORS = { ok: '#2F6B4F', low: '#B54708', background: '#FFFFFF', mockupLow: '#E0864A' } as const
