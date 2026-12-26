import type { FoodEntry, PortionType } from '../types'

export function isPortionType(value: unknown): value is PortionType {
  return value === 'unit' || value === 'per100g'
}

/** Normalize an optional/unknown portion type (missing or invalid → 'unit'). */
export function portionOf(value: { portionType?: unknown } | null | undefined): PortionType {
  return value && isPortionType(value.portionType) ? value.portionType : 'unit'
}

/** Raw line total for kcal + quantity in the given portion mode. */
export function lineTotal(kcal: number, quantity: number, portionType: PortionType): number {
  if (portionType === 'per100g') return Math.round((kcal * quantity) / 100)
  return kcal * quantity
}

/** Line total of a logged entry, used for every day total / stats / diff. */
export function entryLineTotal(e: FoodEntry): number {
  return lineTotal(e.kcal, e.quantity, portionOf(e))
}

/** True when protein was recorded (including 0 g). Missing/invalid → false. */
export function hasProtein(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

/** Round protein grams to 1 decimal (storage + display). */
export function roundProtein(n: number): number {
  return Math.round(n * 10) / 10
}

/**
 * Parse an optional protein field. Empty → undefined.
 * Invalid / negative → null (caller shows an error).
 */
export function parseOptionalProtein(value: string): number | undefined | null {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const n = parseFloat(trimmed.replace(',', '.'))
  if (!Number.isFinite(n) || n < 0) return null
  return roundProtein(n)
}

/** Raw line total for protein + quantity in the given portion mode. */
export function proteinLineTotal(
  protein: number,
  quantity: number,
  portionType: PortionType,
): number {
  if (portionType === 'per100g') return (protein * quantity) / 100
  return protein * quantity
}

/**
 * Protein line total of a logged entry, or null when protein was not recorded.
 * Missing protein is not treated as 0 g so old days stay distinguishable.
 */
export function entryProteinTotal(e: FoodEntry): number | null {
  if (!hasProtein(e.protein)) return null
  return proteinLineTotal(e.protein, e.quantity, portionOf(e))
}

/** Sum of recorded protein on a list of entries (missing → 0). */
export function sumProtein(entries: FoodEntry[]): { total: number; hasProtein: boolean } {
  let total = 0
  let recorded = false
  for (const e of entries) {
    const line = entryProteinTotal(e)
    if (line === null) continue
    recorded = true
    total += line
  }
  return { total: roundProtein(total), hasProtein: recorded }
}

const numberFmt = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 2 })

export function formatNumber(n: number): string {
  return numberFmt.format(n)
}

/** Unit suffix for a kcal value, e.g. "kcal/un" or "kcal/100 g". */
export function kcalUnitLabel(portionType: PortionType): string {
  return portionType === 'per100g' ? 'kcal/100 g' : 'kcal/un'
}

/** Compact protein amount, e.g. "12,5 g". */
export function formatProtein(n: number): string {
  return `${formatNumber(roundProtein(n))} g`
}

/** Portion description for a logged entry, or null for a single unit. */
export function entryPortionLabel(e: FoodEntry): string | null {
  if (portionOf(e) === 'per100g') {
    return `${formatNumber(e.quantity)} g · ${e.kcal} kcal/100 g`
  }
  if (e.quantity === 1) return null
  return `${formatNumber(e.quantity)} × ${e.kcal} kcal`
}
