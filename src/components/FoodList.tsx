import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { foodKey, type FoodListItem } from '../lib/foodCatalog'
import { compressImageFile } from '../lib/photo'
import { formatNumber, hasProtein, kcalUnitLabel, parseOptionalProtein } from '../lib/portion'
import type { PhotoChange } from '../hooks/useEntries'
import type { PortionType } from '../types'
import { FoodPhotoField } from './FoodPhotoField'
import { FoodPhotoPlaceholder } from './FoodPhotoPlaceholder'
import { PhotoLightbox } from './PhotoLightbox'
import { PortionToggle } from './PortionToggle'

export type { FoodListItem }

type SortMode = 'freq' | 'az' | 'kcal-asc' | 'kcal-desc'

const SORT_KEY = 'calorie-tracker-lista-sort-v1'
const SORT_OPTIONS: { id: SortMode; label: string }[] = [
  { id: 'freq', label: 'Frequência' },
  { id: 'az', label: 'A → Z' },
  { id: 'kcal-asc', label: 'Menos → mais kcal' },
  { id: 'kcal-desc', label: 'Mais → menos kcal' },
]

function loadSort(): SortMode {
  try {
    const v = localStorage.getItem(SORT_KEY)
    if (SORT_OPTIONS.some((o) => o.id === v)) return v as SortMode
  } catch {
    // ignore
  }
  return 'freq'
}

const collator = new Intl.Collator('pt-PT', { sensitivity: 'base', numeric: true })

function sortFoods(foods: FoodListItem[], mode: SortMode): FoodListItem[] {
  const list = [...foods]
  const byName = (a: FoodListItem, b: FoodListItem) => collator.compare(a.name, b.name)
  switch (mode) {
    case 'az':
      return list.sort((a, b) => byName(a, b) || a.kcal - b.kcal)
    case 'kcal-asc':
      return list.sort((a, b) => a.kcal - b.kcal || byName(a, b))
    case 'kcal-desc':
      return list.sort((a, b) => b.kcal - a.kcal || byName(a, b))
    default:
      return list.sort((a, b) => b.count - a.count || b.lastUsed - a.lastUsed)
  }
}

function countLabel(n: number): string {
  if (n === 0) return 'Ainda não registado'
  return `${n}× ${n === 1 ? 'vez' : 'vezes'}`
}

interface EditorProps {
  title: string
  initialName?: string
  initialKcal?: number
  initialProtein?: number
  initialPortion?: PortionType
  /** Existing photo preview URL (from IndexedDB cache) */
  initialPhotoUrl?: string
  historyCount?: number
  submitLabel: string
  validate: (name: string, kcal: number, portionType: PortionType) => string | null
  onSubmit: (
    name: string,
    kcal: number,
    portionType: PortionType,
    applyToHistory: boolean,
    photo: PhotoChange,
    protein?: number,
  ) => Promise<void> | void
  onCancel: () => void
}

function FoodEditor({
  title,
  initialName = '',
  initialKcal,
  initialProtein,
  initialPortion = 'unit',
  initialPhotoUrl,
  historyCount = 0,
  submitLabel,
  validate,
  onSubmit,
  onCancel,
}: EditorProps) {
  const [name, setName] = useState(initialName)
  const [kcal, setKcal] = useState(initialKcal !== undefined ? String(initialKcal) : '')
  const [protein, setProtein] = useState(
    initialProtein !== undefined ? String(initialProtein) : '',
  )
  const [portionType, setPortionType] = useState<PortionType>(initialPortion)
  const [applyToHistory, setApplyToHistory] = useState(false)
  const portionChanged = portionType !== initialPortion
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  /** Preview shown in the form (may be new compressed data URL) */
  const [previewUrl, setPreviewUrl] = useState<string | undefined>(initialPhotoUrl)
  /** Pending photo mutation relative to the saved food */
  const [photoChange, setPhotoChange] = useState<PhotoChange>({ action: 'keep' })
  const ref = useRef<HTMLFormElement>(null)

  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [])

  async function handlePhotoFile(file: File) {
    setPhotoBusy(true)
    setError('')
    try {
      const dataUrl = await compressImageFile(file)
      setPreviewUrl(dataUrl)
      setPhotoChange({ action: 'set', dataUrl })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível usar a foto')
    } finally {
      setPhotoBusy(false)
    }
  }

  function removePhoto() {
    setPreviewUrl(undefined)
    // Clear a newly picked photo, or mark a saved photo for deletion.
    setPhotoChange(initialPhotoUrl ? { action: 'remove' } : { action: 'keep' })
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const clean = name.trim()
    const k = parseInt(kcal, 10)
    if (!clean) return setError('Indica o nome do alimento.')
    if (!Number.isFinite(k) || k <= 0) return setError('Indica as calorias (número positivo).')
    const proteinParsed = parseOptionalProtein(protein)
    if (proteinParsed === null) {
      return setError('A proteína deve ser um número igual ou superior a 0.')
    }
    const problem = validate(clean, k, portionType)
    if (problem) return setError(problem)
    setBusy(true)
    try {
      await onSubmit(
        clean,
        k,
        portionType,
        applyToHistory && !portionChanged,
        photoChange,
        proteinParsed,
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form ref={ref} className="food-editor" onSubmit={handleSubmit}>
      <h2 className="food-editor-title">{title}</h2>
      <PortionToggle value={portionType} onChange={setPortionType} />

      <FoodPhotoField
        previewUrl={previewUrl}
        photoBusy={photoBusy}
        disabled={busy}
        onFile={(file) => void handlePhotoFile(file)}
        onRemove={removePhoto}
      />

      <div className="food-editor-fields">
        <label className="field">
          <span>Alimento</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="ex. iogurte natural"
            autoComplete="off"
            autoFocus
          />
        </label>
        <label className="field">
          <span>{portionType === 'per100g' ? 'kcal/100 g' : 'kcal/un'}</span>
          <input
            inputMode="numeric"
            pattern="[0-9]*"
            value={kcal}
            onChange={(e) => setKcal(e.target.value)}
            placeholder={portionType === 'per100g' ? 'ex. 50' : 'ex. 79'}
          />
        </label>
        <label className="field">
          <span>{portionType === 'per100g' ? 'prot./100 g' : 'proteína (g)'}</span>
          <input
            inputMode="decimal"
            value={protein}
            onChange={(e) => setProtein(e.target.value)}
            placeholder={portionType === 'per100g' ? 'ex. 3,5' : 'ex. 12'}
          />
        </label>
      </div>
      {historyCount > 0 && portionChanged && (
        <p className="food-editor-note">
          Ao mudar entre unidade e 100 g, os registos anteriores ficam como estão.
        </p>
      )}
      {historyCount > 0 && !portionChanged && (
        <label className="food-editor-check">
          <input
            type="checkbox"
            checked={applyToHistory}
            onChange={(e) => setApplyToHistory(e.target.checked)}
          />
          <span>
            {historyCount === 1
              ? 'Aplicar também ao registo anterior'
              : `Aplicar também aos ${historyCount} registos anteriores`}
            <small>Os totais desses dias podem mudar. Por omissão só a Lista muda.</small>
          </span>
        </label>
      )}
      {error && <p className="form-error">{error}</p>}
      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy || photoBusy}>
          {busy ? 'A guardar…' : submitLabel}
        </button>
      </div>
    </form>
  )
}

interface Props {
  foods: FoodListItem[]
  photoUrls: Record<string, string>
  onPick: (food: {
    name: string
    kcal: number
    portionType: PortionType
    protein?: number
  }) => void
  onAdd: (
    name: string,
    kcal: number,
    portionType: PortionType,
    photo: PhotoChange,
    protein?: number,
  ) => Promise<void> | void
  onEdit: (
    item: FoodListItem,
    name: string,
    kcal: number,
    portionType: PortionType,
    applyToHistory: boolean,
    photo: PhotoChange,
    protein?: number | null,
  ) => Promise<number>
  onRemove: (item: FoodListItem) => void | Promise<void>
  onToast: (msg: string) => void
}

export function FoodList({
  foods,
  photoUrls,
  onPick,
  onAdd,
  onEdit,
  onRemove,
  onToast,
}: Props) {
  const [query, setQuery] = useState('')
  const [sortMode, setSortMode] = useState<SortMode>(() => loadSort())
  const [adding, setAdding] = useState(false)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [lightbox, setLightbox] = useState<{ url: string; name: string } | null>(null)
  const closeLightbox = useCallback(() => setLightbox(null), [])

  function changeSort(mode: SortMode) {
    setSortMode(mode)
    try {
      localStorage.setItem(SORT_KEY, mode)
    } catch {
      // ignore
    }
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = q ? foods.filter((f) => f.name.toLowerCase().includes(q)) : foods
    return sortFoods(filtered, sortMode)
  }, [foods, query, sortMode])

  function findDuplicate(
    name: string,
    kcal: number,
    portionType: PortionType,
    except?: FoodListItem,
  ) {
    const key = foodKey(name, kcal, portionType)
    return foods.find((f) => f !== except && f.key === key)
  }

  function handleRemove(item: FoodListItem) {
    const extra =
      item.count > 0
        ? `\n\nOs ${item.count} ${item.count === 1 ? 'registo' : 'registos'} nos dias anteriores ficam intactos.`
        : ''
    const ok = window.confirm(`Remover «${item.name}» (${item.kcal} ${kcalUnitLabel(item.portionType)}) da Lista?${extra}`)
    if (!ok) return
    if (editingKey === item.key) setEditingKey(null)
    void onRemove(item)
    onToast('Removido da Lista')
  }

  return (
    <div className="food-list-view">
      <h1 className="page-title">Lista</h1>
      <p className="hint">
        Toca num alimento para o adicionar. ✎ edita (podes pôr foto), ✕ remove só da Lista (o histórico fica).
      </p>

      {adding ? (
        <FoodEditor
          title="Novo alimento"
          submitLabel="Guardar na Lista"
          validate={(n, k, pt) =>
            findDuplicate(n, k, pt) ? 'Esse alimento já está na Lista.' : null
          }
          onCancel={() => setAdding(false)}
          onSubmit={async (n, k, pt, _apply, photo, protein) => {
            await onAdd(n, k, pt, photo, protein)
            setAdding(false)
            onToast('Adicionado à Lista')
          }}
        />
      ) : (
        <button
          type="button"
          className="btn btn-ghost food-add-btn"
          onClick={() => {
            setEditingKey(null)
            setAdding(true)
          }}
        >
          + Adicionar alimento à Lista
        </button>
      )}

      <label className="field food-search-field">
        <span className="visually-hidden">Pesquisar</span>
        <input
          type="search"
          className="food-search-input"
          placeholder="Pesquisar alimento…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoCapitalize="off"
          autoCorrect="off"
          enterKeyHint="search"
        />
      </label>

      {foods.length > 1 && (
        <div className="sort-bar" role="group" aria-label="Ordenar alimentos">
          <span className="sort-label">Ordenar</span>
          <div className="sort-options food-sort-options">
            {SORT_OPTIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                className={sortMode === o.id ? 'sort-btn active' : 'sort-btn'}
                aria-pressed={sortMode === o.id}
                onClick={() => changeSort(o.id)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {foods.length === 0 ? (
        <p className="empty-state">Ainda não há alimentos na Lista.</p>
      ) : visible.length === 0 ? (
        <p className="empty-state">Nenhum alimento corresponde à pesquisa.</p>
      ) : (
        <ul className="food-list">
          {visible.map((f) =>
            editingKey === f.key ? (
              <li key={f.key}>
                <FoodEditor
                  title="Editar alimento"
                  initialName={f.name}
                  initialKcal={f.kcal}
                  initialProtein={f.protein}
                  initialPortion={f.portionType}
                  initialPhotoUrl={f.photoId ? photoUrls[f.photoId] : undefined}
                  historyCount={f.count}
                  submitLabel="Guardar"
                  validate={() => null}
                  onCancel={() => setEditingKey(null)}
                  onSubmit={async (n, k, pt, apply, photo, protein) => {
                    const merged = findDuplicate(n, k, pt, f)
                    const changed = await onEdit(
                      f,
                      n,
                      k,
                      pt,
                      apply,
                      photo,
                      protein === undefined ? null : protein,
                    )
                    setEditingKey(null)
                    onToast(
                      changed > 0
                        ? `Lista e ${changed} ${changed === 1 ? 'registo atualizado' : 'registos atualizados'}`
                        : merged
                          ? 'Juntado ao alimento existente'
                          : 'Lista atualizada',
                    )
                  }}
                />
              </li>
            ) : (
              <li key={f.key} className="food-list-row">
                {f.photoId && photoUrls[f.photoId] ? (
                  <button
                    type="button"
                    className="food-list-thumb-btn"
                    onClick={(ev) => {
                      ev.stopPropagation()
                      setLightbox({ url: photoUrls[f.photoId!], name: f.name })
                    }}
                    aria-label={`Ver foto de ${f.name}`}
                  >
                    <img src={photoUrls[f.photoId]} alt="" className="food-list-thumb" />
                  </button>
                ) : (
                  <span className="food-list-thumb-btn" aria-hidden>
                    <FoodPhotoPlaceholder className="food-list-thumb food-list-thumb-empty" />
                  </span>
                )}
                <button
                  type="button"
                  className="food-list-item"
                  onClick={() =>
                    onPick({
                      name: f.name,
                      kcal: f.kcal,
                      portionType: f.portionType,
                      protein: f.protein,
                    })
                  }
                  aria-label={`Adicionar ${f.name}, ${f.kcal} ${kcalUnitLabel(f.portionType)}${
                    hasProtein(f.protein) ? `, ${formatNumber(f.protein)} g proteína` : ''
                  }`}
                >
                  <span className="food-list-left">
                    <span className="food-list-name">{f.name}</span>
                    <span className="food-list-count">{countLabel(f.count)}</span>
                  </span>
                  <span className="food-list-kcal">
                    {f.kcal}
                    <span className="food-list-kcal-unit"> {kcalUnitLabel(f.portionType)}</span>
                    {hasProtein(f.protein) && (
                      <span className="food-list-protein">{formatNumber(f.protein)} g</span>
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  className="food-list-action"
                  onClick={() => {
                    setAdding(false)
                    setEditingKey(f.key)
                  }}
                  aria-label={`Editar ${f.name}`}
                >
                  ✎
                </button>
                <button
                  type="button"
                  className="food-list-action food-list-action-delete"
                  onClick={() => handleRemove(f)}
                  aria-label={`Remover ${f.name} da Lista`}
                >
                  ✕
                </button>
              </li>
            ),
          )}
        </ul>
      )}

      {lightbox && (
        <PhotoLightbox url={lightbox.url} name={lightbox.name} onClose={closeLightbox} />
      )}
    </div>
  )
}
