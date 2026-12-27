import { describe, expect, it } from 'vitest'
import { NBSP, formatDate, formatNumber, formatWithUnit, parseDateInput, toDateInput } from './format'

describe('formatNumber', () => {
  it('nutzt das Dezimalkomma', () => {
    expect(formatNumber(1.6, 1)).toBe('1,6')
    expect(formatNumber(0.02, 2)).toBe('0,02')
  })

  it('setzt keine Tausenderpunkte', () => {
    expect(formatNumber(1669)).toBe('1669')
  })

  it('rundet auf die gewünschten Nachkommastellen', () => {
    expect(formatNumber(13.7)).toBe('14')
    expect(formatNumber(7.84, 1)).toBe('7,8')
  })

  it('füllt fehlende Nachkommastellen auf', () => {
    expect(formatNumber(2, 1)).toBe('2,0')
  })
})

describe('formatWithUnit', () => {
  it('trennt Zahl und Einheit mit geschütztem Leerzeichen', () => {
    expect(formatWithUnit(14, 'g')).toBe(`14${NBSP}g`)
    expect(formatWithUnit(399, 'kcal')).toBe(`399${NBSP}kcal`)
  })
})

describe('formatDate', () => {
  it('zeigt Tag und Monat zweistellig', () => {
    expect(formatDate(new Date(2026, 9, 7, 23, 30))).toBe('07.10.2026')
    expect(formatDate(new Date(2026, 0, 1))).toBe('01.01.2026')
  })
})

describe('toDateInput / parseDateInput', () => {
  it('nimmt den Tag in Ortszeit, auch kurz nach Mitternacht', () => {
    expect(toDateInput(new Date(2026, 0, 5, 0, 10))).toBe('2026-01-05')
    expect(toDateInput(new Date(2026, 11, 27, 23, 50))).toBe('2026-12-27')
  })

  it('liest den Wert als Ortszeit zurück', () => {
    expect(parseDateInput('2026-12-27')).toEqual(new Date(2026, 11, 27))
  })

  it('liefert null für leere und ungültige Werte', () => {
    expect(parseDateInput('')).toBeNull()
    expect(parseDateInput('27.12.2026')).toBeNull()
    expect(parseDateInput('2026-02-31')).toBeNull()
  })
})
