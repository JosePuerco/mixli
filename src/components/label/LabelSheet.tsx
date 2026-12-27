// Etikett-Sheet im Müsli-Detail (prototypes/MuesliDetail.dc.html): Titel, Format, Datum und Füllmenge,
// Vorschau in Originalgröße auf grauer Fläche, darunter „Drucken“ und „Als Bild“. Passt der Text selbst klein nicht aufs Etikett,
// steht unter der Vorschau ein Hinweis.
// Datum (Vorgabe heute) und Füllmenge (Vorgabe: Menge aus dem Detail) gelten nur fürs Etikett und werden
// nicht gespeichert.
// Drucken: Systemdruck des A4-Bogens (PrintSheet; dort auch „Als PDF sichern“). Als installierte App auf
// iPhone/iPad stattdessen der Bogen als PDF über das Teilen-Menü (dort „Drucken“, „In Dateien sichern“ …).
// Bild (ein Etikett) über das Teilen-Menü. Einen eigenen PDF-Button gibt es nicht mehr: Auf dem iPhone tat
// er dasselbe wie „Drucken“.
import { useId, useMemo, useRef, useState } from 'react'
import type { Mix } from '../../db/types'
import { buildLabel, labelFileName, type LabelData } from '../../domain/label'
import { formatGrams } from '../../domain/rounding'
import { totalGrams } from '../../domain/mix'
import { parseDateInput, toDateInput } from '../../lib/format'
import { isAbort, isShareBlocked, shareOrDownload } from '../../lib/share'
import { AmountSheet, TOTAL_QUICK } from '../mix/AmountSheet'
import { BottomSheet } from '../ui/BottomSheet'
import { Button, type ButtonVariant } from '../ui/Button'
import { FieldError } from '../ui/FieldError'
import { Label, useLabelFit } from './Label'
import { renderLabelPng, renderSheetPdf } from './labelExport'
import { PrintSheet } from './PrintSheet'

interface LabelSheetProps {
  open: boolean
  onClose: () => void
  /** Müsli mit den Mengen, wie sie das Detail gerade zeigt (evtl. umgerechnet). */
  mix: Pick<Mix, 'name' | 'items'>
}

export function LabelSheet({ open, onClose, mix }: LabelSheetProps) {
  const total = totalGrams(mix.items)
  // „Heute“ wird bei jedem Öffnen neu bestimmt, falls die App über Nacht offen war.
  const [today, setToday] = useState(() => new Date())
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setToday(new Date())
  }
  const [chosenDate, setChosenDate] = useState<Date | null>(null)
  // Die eigene Füllmenge gilt nur für die Gesamtmenge, zu der sie eingegeben wurde: Wird im Detail
  // umgerechnet, startet das Etikett wieder mit der neuen Menge.
  const [chosenFill, setChosenFill] = useState<{ grams: number; total: number } | null>(null)
  const [amountOpen, setAmountOpen] = useState(false)

  const madeOn = chosenDate ?? today
  const fillGrams = chosenFill?.total === total ? chosenFill.grams : total
  const data = useMemo(() => buildLabel(mix, { madeOn, fillGrams }), [mix, madeOn, fillGrams])

  return (
    <>
      <BottomSheet open={open} onClose={onClose} title="Etikett">
        <p className="px-1 text-sm font-medium text-text-muted">70 × 42,3 mm · A4-Bogen mit 21 Etiketten</p>
        {data && (
          <div className="flex flex-col rounded-input bg-surface-muted px-gap-lg">
            <label className="flex min-h-13 items-center justify-between gap-gap-md border-b border-border">
              <span className="shrink-0 text-sm font-medium text-text-muted">Hergestellt am</span>
              <input
                type="date"
                // Leeren (z. B. „Zurücksetzen“ auf dem iPhone) stellt wieder auf heute.
                value={toDateInput(madeOn)}
                onChange={(e) => setChosenDate(parseDateInput(e.target.value))}
                className="h-11 min-w-0 appearance-none bg-transparent text-right text-body font-bold outline-none"
              />
            </label>
            <button
              type="button"
              onClick={() => setAmountOpen(true)}
              className="flex min-h-13 items-center justify-between gap-gap-md text-left"
            >
              <span className="text-sm font-medium text-text-muted">Füllmenge</span>
              <span className="text-body font-bold">{formatGrams(fillGrams)}</span>
            </button>
          </div>
        )}
        {data ? <LabelContent data={data} /> : <p className="px-1 text-body font-medium">Dieses Müsli hat keine Zutaten.</p>}
      </BottomSheet>
      <AmountSheet
        open={open && amountOpen}
        name="Füllmenge"
        grams={fillGrams}
        quick={TOTAL_QUICK}
        required
        onClose={() => setAmountOpen(false)}
        onApply={(grams) => {
          setChosenFill({ grams, total })
          setAmountOpen(false)
        }}
      />
    </>
  )
}

/**
 * Als installierte App (vom Home-Bildschirm) ignoriert iOS window.print() – es passiert einfach nichts.
 * navigator.standalone gibt es nur in Safari auf iPhone/iPad und ist nur in diesem Modus true.
 */
function printViaShare(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true
}

type ExportKind = 'print' | 'png'

const exportText: Record<ExportKind, { idle: string; pending: string; error: string }> = {
  print: { idle: 'Drucken', pending: 'Drucken', error: 'Die Druckdatei konnte nicht erstellt werden.' },
  png: { idle: 'Als Bild', pending: 'Bild teilen', error: 'Das Bild konnte nicht erstellt werden.' },
}

function LabelContent({ data }: { data: LabelData }) {
  const labelRef = useRef<HTMLDivElement>(null)
  const { layout, fits } = useLabelFit(labelRef, data)
  const errorId = useId()
  const [busy, setBusy] = useState<ExportKind | null>(null)
  /** Fertige Datei, falls das Teilen-Menü einen zweiten Tipp braucht (Safari, siehe isShareBlocked). */
  const [prepared, setPending] = useState<{ kind: ExportKind; file: File; data: LabelData } | null>(null)
  // Nach einer Änderung von Datum oder Füllmenge ist die Datei veraltet und wird neu erstellt.
  const pending = prepared?.data === data ? prepared : null
  const [error, setError] = useState<string>()
  const title = `Etikett „${data.name}“`

  async function createFile(kind: ExportKind): Promise<File> {
    const node = labelRef.current
    if (!node) throw new Error('Keine Vorschau zum Zeichnen.')
    const png = await renderLabelPng(node)
    if (kind === 'png') return new File([png], labelFileName(data.name, 'png'), { type: 'image/png' })
    const pdf = await renderSheetPdf(png, title)
    return new File([pdf], labelFileName(data.name, 'pdf'), { type: 'application/pdf' })
  }

  async function exportLabel(kind: ExportKind) {
    setError(undefined)
    setBusy(kind)
    let file = pending?.kind === kind ? pending.file : null
    const isRetry = file !== null
    try {
      file ??= await createFile(kind)
      await shareOrDownload(file, title, isRetry)
      setPending(null)
    } catch (e) {
      if (isAbort(e)) return
      if (file && isShareBlocked(e)) {
        // Erstellen hat zu lange gedauert: Datei bereithalten, der nächste Tipp teilt sie sofort.
        setPending({ kind, file, data })
        return
      }
      console.error(e)
      setError(exportText[kind].error)
    } finally {
      setBusy(null)
    }
  }

  function print() {
    if (printViaShare()) exportLabel('print')
    else window.print()
  }

  function actionButton(kind: ExportKind, variant: ButtonVariant, onClick: () => void) {
    return (
      <Button
        variant={variant}
        size="md"
        className="px-2"
        disabled={busy !== null}
        aria-busy={busy === kind}
        aria-describedby={error ? errorId : undefined}
        onClick={onClick}
      >
        {busy === kind ? 'Moment …' : pending?.kind === kind ? exportText[kind].pending : exportText[kind].idle}
      </Button>
    )
  }

  return (
    <>
      <div className="flex h-65 items-center justify-center rounded-input bg-surface-muted">
        <Label ref={labelRef} data={data} layout={layout} preview />
      </div>
      {!fits && (
        <p role="status" className="px-1 text-sm font-medium text-text-muted">
          Zu viele Zutaten für das Etikett: Ein Teil der Zutatenliste ist abgeschnitten. Kürzere Zutatennamen
          schaffen Platz.
        </p>
      )}

      <div className="grid grid-cols-2 gap-gap-sm">
        {actionButton('print', 'primary', print)}
        {actionButton('png', 'muted', () => exportLabel('png'))}
      </div>
      {pending && !busy && (
        <p role="status" className="px-1 text-caption font-semibold text-text">
          Fertig – tippe noch einmal auf „{exportText[pending.kind].pending}“.
        </p>
      )}
      {error && <FieldError id={errorId}>{error}</FieldError>}

      <PrintSheet data={data} layout={layout} />
    </>
  )
}
