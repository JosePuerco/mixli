// Zahlen für die Anzeige: deutsches Dezimalkomma, keine Tausenderpunkte (wie auf Etiketten: „1669 kJ“).
// Einheiten werden mit geschütztem Leerzeichen angehängt, damit „14 g“ nie umbricht.

export const NBSP = ' '

const formatters = new Map<number, Intl.NumberFormat>()

function formatter(decimals: number): Intl.NumberFormat {
  let f = formatters.get(decimals)
  if (!f) {
    f = new Intl.NumberFormat('de-DE', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: false,
    })
    formatters.set(decimals, f)
  }
  return f
}

/** Formatiert eine Zahl mit fester Anzahl Nachkommastellen und Dezimalkomma. */
export function formatNumber(value: number, decimals = 0): string {
  return formatter(decimals).format(value)
}

/** Formatiert eine Zahl mit Einheit, z. B. formatWithUnit(14, 'g') → „14 g“. */
export function formatWithUnit(value: number, unit: string, decimals = 0): string {
  return `${formatNumber(value, decimals)}${NBSP}${unit}`
}

const dateFormatter = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })

/** Datum wie auf dem Etikett: „07.10.2026“ (Ortszeit des Geräts). */
export function formatDate(date: Date): string {
  return dateFormatter.format(date)
}

/** Datum für <input type="date">: „2026-10-07“ in Ortszeit (toISOString wäre UTC, nachts also der Vortag). */
export function toDateInput(date: Date): string {
  const pad = (n: number, length: number) => String(n).padStart(length, '0')
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`
}

/** Wert aus <input type="date"> als Datum in Ortszeit. null, wenn leer oder ungültig. */
export function parseDateInput(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!m) return null
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return toDateInput(date) === value ? date : null
}
