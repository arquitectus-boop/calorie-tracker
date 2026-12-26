import type { AppSettings, FoodEntry } from '../types'
import { loadSettings, saveSettings } from './settings'
import { isThemeId } from './theme'
import { hasProtein, isPortionType, roundProtein } from './portion'
import {
  loadBurnedMap,
  loadEntries,
  replaceAllBurned,
  replaceAllEntries,
} from './storage'
import {
  loadCatalog,
  parseCatalog,
  saveCatalog,
  type FoodCatalog,
} from './foodCatalog'
import {
  loadAllPhotos,
  parsePhotoMap,
  replaceAllPhotos,
} from './photo'

export interface CalorieBackup {
  version: 1
  exportedAt: string
  entries: FoodEntry[]
  burned: Record<string, number>
  settings: AppSettings
  /** Lista catalog (added in a later release; optional for older backups) */
  foods?: FoodCatalog
  /**
   * Compressed food photos (photoId → JPEG data URL).
   * Optional for older backups; when present, restores IndexedDB photos.
   */
  photos?: Record<string, string>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isFoodEntry(value: unknown): value is FoodEntry {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(String(value.date)) &&
    isFiniteNumber(value.kcal) &&
    value.kcal >= 0 &&
    typeof value.name === 'string' &&
    isFiniteNumber(value.quantity) &&
    value.quantity > 0 &&
    // Optional: older backups have no portionType (→ 'unit')
    (value.portionType === undefined || isPortionType(value.portionType)) &&
    // Optional: older backups have no protein (→ not recorded)
    (value.protein === undefined || hasProtein(value.protein)) &&
    // Optional: older backups have no inList flag (→ shown in the Lista)
    (value.inList === undefined || typeof value.inList === 'boolean') &&
    isFiniteNumber(value.createdAt) &&
    isFiniteNumber(value.updatedAt)
  )
}

function normalizeEntry(entry: FoodEntry): FoodEntry {
  if (entry.protein === undefined) return entry
  if (!hasProtein(entry.protein)) {
    const rest = { ...entry }
    delete rest.protein
    return rest
  }
  const rounded = roundProtein(entry.protein)
  return rounded === entry.protein ? entry : { ...entry, protein: rounded }
}

function isSettings(value: unknown): value is AppSettings {
  if (!isRecord(value)) return false
  return (
    isFiniteNumber(value.basalKcal) &&
    value.basalKcal >= 0 &&
    isFiniteNumber(value.watchErrorPercent) &&
    value.watchErrorPercent >= 0 &&
    value.watchErrorPercent <= 100 &&
    isThemeId(value.themeId)
  )
}

export function parseBackup(value: unknown): CalorieBackup {
  if (!isRecord(value) || value.version !== 1) {
    throw new Error('Cópia inválida ou versão não suportada')
  }
  if (
    typeof value.exportedAt !== 'string' ||
    !Number.isFinite(Date.parse(value.exportedAt)) ||
    !Array.isArray(value.entries) ||
    !value.entries.every(isFoodEntry) ||
    !isRecord(value.burned) ||
    !Object.values(value.burned).every(
      (kcal) => isFiniteNumber(kcal) && kcal >= 0,
    ) ||
    !isSettings(value.settings)
  ) {
    throw new Error('O ficheiro não tem um formato de cópia válido')
  }

  let foods: FoodCatalog | undefined
  if (value.foods !== undefined) {
    const parsed = parseCatalog(value.foods)
    if (!parsed) throw new Error('A lista de alimentos da cópia é inválida')
    foods = parsed
  }

  let photos: Record<string, string> | undefined
  if (value.photos !== undefined) {
    const parsed = parsePhotoMap(value.photos)
    if (!parsed) throw new Error('As fotos da cópia são inválidas')
    photos = parsed
  }

  return {
    version: 1,
    exportedAt: value.exportedAt,
    entries: value.entries.map(normalizeEntry),
    burned: value.burned as Record<string, number>,
    settings: value.settings,
    ...(foods ? { foods } : {}),
    ...(photos ? { photos } : {}),
  }
}

export async function readBackupFile(file: File): Promise<CalorieBackup> {
  let parsed: unknown
  try {
    parsed = JSON.parse(await file.text())
  } catch {
    throw new Error('Não foi possível ler o ficheiro JSON')
  }
  return parseBackup(parsed)
}

export async function createBackup(): Promise<CalorieBackup> {
  const [entries, burned, photos] = await Promise.all([
    loadEntries(),
    loadBurnedMap(),
    loadAllPhotos(),
  ])
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    entries,
    burned,
    settings: loadSettings(),
    foods: loadCatalog(),
    ...(Object.keys(photos).length > 0 ? { photos } : {}),
  }
}

function localDateStamp(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export async function downloadBackup(backup: CalorieBackup): Promise<void> {
  const filename = `calorias-backup-${localDateStamp(new Date())}.json`
  const json = JSON.stringify(backup, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const file = new File([blob], filename, { type: 'application/json' })

  if (
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      files: [file],
      title: 'Cópia de segurança das calorias',
    })
    return
  }

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export async function restoreBackup(backup: CalorieBackup): Promise<void> {
  await replaceAllEntries(backup.entries)
  await replaceAllBurned(backup.burned)
  saveSettings(backup.settings)
  // Older backups have no Lista catalog: keep the current one in that case.
  if (backup.foods) saveCatalog(backup.foods)
  // Photos: replace when the backup includes a photos map (even empty).
  // Older backups without photos leave IndexedDB photos untouched.
  if (backup.photos !== undefined) await replaceAllPhotos(backup.photos)
}
