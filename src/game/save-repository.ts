import { isToyRuntime, toyCloudClient, type ToyCloudClient } from '../lib/platform'
import {
  createSaveSlot,
  deleteSaveSlot,
  importSaveSlot,
  loadSaveSlot,
  MAX_SAVE_SLOTS,
  persistSaveSlot,
  readSaveLibrary,
  SAVE_LIBRARY_KEY,
  type SaveLibrary,
  type SaveSlot,
} from './save-slots'
import type { GameState } from './types'

type LocalStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type SaveMode = 'local' | 'toy'
export type SaveSyncStatus = 'local' | 'syncing' | 'synced' | 'pending' | 'conflict' | 'unavailable'

export interface SaveConflict {
  id: string
  local: SaveSlot
  cloud: SaveSlot
  cloudRevision: number
}

export interface SaveSyncSnapshot {
  mode: SaveMode
  status: SaveSyncStatus
  pending: number
  conflicts: SaveConflict[]
  message: string
}

interface SlotSync {
  baseRevision: number
  dirty: boolean
  token?: number
}

interface SyncMetadata {
  version: 1
  slots: Record<string, SlotSync>
  deleted: Record<string, number>
}

interface CloudIndexEntry {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  revision: number
}

interface CloudIndex {
  version: 1
  activeId?: string
  slots: CloudIndexEntry[]
  deleted: Record<string, number>
}

interface CloudEnvelope {
  version: 1
  revision: number
  slot: SaveSlot
}

export interface SaveRepositoryOptions {
  mode?: SaveMode
  store?: LocalStore
  cloud?: ToyCloudClient | null
  now?: () => number
  delay?: (run: () => void) => unknown
}

const CLOUD_INDEX = 'ptcg:v1:index'
const CLOUD_SLOT_PREFIX = 'ptcg:v1:slot:'
const SYNC_KEY = 'ptcg:save-sync-v1'
const CONFLICT_KEY = 'ptcg:save-conflicts-v1'

const emptyIndex = (): CloudIndex => ({ version: 1, slots: [], deleted: {} })
const emptyMetadata = (): SyncMetadata => ({ version: 1, slots: {}, deleted: {} })
const slotKey = (id: string) => CLOUD_SLOT_PREFIX + id

function isSlot(value: unknown): value is SaveSlot {
  if (!value || typeof value !== 'object') return false
  const slot = value as Partial<SaveSlot>
  return typeof slot.id === 'string' && !!slot.id && typeof slot.name === 'string' &&
    typeof slot.raw === 'string' && Number.isSafeInteger(slot.createdAt) && Number.isSafeInteger(slot.updatedAt)
}

function parseObject<T>(value: unknown): T | undefined {
  if (typeof value === 'string') {
    try { return JSON.parse(value) as T } catch { return undefined }
  }
  return value && typeof value === 'object' ? value as T : undefined
}

function validIndex(value: unknown): CloudIndex | undefined {
  const index = parseObject<CloudIndex>(value)
  if (!index || index.version !== 1 || !Array.isArray(index.slots)) return undefined
  if (index.slots.some(slot => !slot || typeof slot.id !== 'string' || !Number.isSafeInteger(slot.revision))) return undefined
  return { ...index, deleted: index.deleted && typeof index.deleted === 'object' ? index.deleted : {} }
}

function validEnvelope(value: unknown): CloudEnvelope | undefined {
  const envelope = parseObject<CloudEnvelope>(value)
  if (!envelope || envelope.version !== 1 || !Number.isSafeInteger(envelope.revision) || !isSlot(envelope.slot)) return undefined
  return envelope
}

function indexEntry(slot: SaveSlot, revision: number): CloudIndexEntry {
  return { id: slot.id, name: slot.name, createdAt: slot.createdAt, updatedAt: slot.updatedAt, revision }
}

/**
 * Local storage remains the synchronous write-ahead cache. Toy cloud storage
 * receives debounced checkpoints and never blocks game rules or rendering.
 */
export class SaveRepository {
  readonly mode: SaveMode
  readonly store: LocalStore
  private readonly cloud: ToyCloudClient | null
  private readonly now: () => number
  private readonly delay: (run: () => void) => unknown
  private readonly listeners = new Set<(snapshot: SaveSyncSnapshot) => void>()
  private metadata: SyncMetadata
  private conflicts: SaveConflict[]
  private status: SaveSyncStatus
  private message = ''
  private scheduled = false
  private flushing: Promise<void> | undefined
  private changeToken: number

  constructor(options: SaveRepositoryOptions = {}) {
    this.mode = options.mode ?? (isToyRuntime() ? 'toy' : 'local')
    this.store = options.store ?? localStorage
    this.cloud = this.mode === 'toy' ? (options.cloud === undefined ? toyCloudClient() : options.cloud) : null
    this.now = options.now ?? Date.now
    this.delay = options.delay ?? ((run) => setTimeout(run, 900))
    this.metadata = this.readMetadata()
    this.changeToken = Math.max(0, ...Object.values(this.metadata.slots).map(slot => slot.token ?? 0))
    this.conflicts = this.readConflicts()
    this.status = this.mode === 'local' ? 'local' : this.cloud ? 'pending' : 'unavailable'
  }

  snapshot(): SaveSyncSnapshot {
    const pending = Object.values(this.metadata.slots).filter(slot => slot.dirty).length + Object.keys(this.metadata.deleted).length
    return { mode: this.mode, status: this.status, pending, conflicts: [...this.conflicts], message: this.message }
  }

  subscribe(listener: (snapshot: SaveSyncSnapshot) => void) {
    this.listeners.add(listener)
    listener(this.snapshot())
    return () => this.listeners.delete(listener)
  }

  /** Flushes at browser lifecycle boundaries without depending on React state. */
  bindLifecycle() {
    if (this.mode !== 'toy' || typeof window === 'undefined') return () => {}
    const flush = () => { void this.flush() }
    const visibility = () => { if (document.visibilityState === 'hidden') flush() }
    const visible = () => { if (document.visibilityState === 'visible') flush() }
    window.addEventListener('online', flush)
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', visibility)
    document.addEventListener('visibilitychange', visible)
    return () => {
      window.removeEventListener('online', flush)
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', visibility)
      document.removeEventListener('visibilitychange', visible)
    }
  }

  private notify() {
    const snapshot = this.snapshot()
    for (const listener of this.listeners) listener(snapshot)
  }

  private setStatus(status: SaveSyncStatus, message = '') {
    this.status = status
    this.message = message
    this.notify()
  }

  private readMetadata(): SyncMetadata {
    const raw = this.store.getItem(SYNC_KEY)
    if (!raw) return emptyMetadata()
    try {
      const parsed = JSON.parse(raw) as SyncMetadata
      if (parsed.version !== 1 || !parsed.slots || typeof parsed.slots !== 'object') return emptyMetadata()
      return { version: 1, slots: parsed.slots, deleted: parsed.deleted && typeof parsed.deleted === 'object' ? parsed.deleted : {} }
    } catch {
      return emptyMetadata()
    }
  }

  private writeMetadata() {
    this.store.setItem(SYNC_KEY, JSON.stringify(this.metadata))
  }

  private readConflicts(): SaveConflict[] {
    const raw = this.store.getItem(CONFLICT_KEY)
    if (!raw) return []
    try {
      const parsed = JSON.parse(raw) as SaveConflict[]
      return Array.isArray(parsed) ? parsed.filter(item => item && isSlot(item.local) && isSlot(item.cloud) && Number.isSafeInteger(item.cloudRevision)) : []
    } catch {
      return []
    }
  }

  private writeConflicts() {
    if (this.conflicts.length) this.store.setItem(CONFLICT_KEY, JSON.stringify(this.conflicts))
    else this.store.removeItem(CONFLICT_KEY)
  }

  private writeLibrary(library: SaveLibrary) {
    this.store.setItem(SAVE_LIBRARY_KEY, JSON.stringify(library))
  }

  async loadLibrary() {
    const local = readSaveLibrary(this.store)
    if (this.mode === 'local') return local
    if (!this.cloud) {
      this.setStatus('unavailable', 'Toy 云存档未连接，进度仅保存在本机。')
      return local
    }
    try {
      return await this.reconcile(local)
    } catch {
      this.setStatus('unavailable', '暂时无法连接 Toy 云存档，进度已保存在本机，稍后会自动重试。')
      return local
    }
  }

  private async reconcile(local: SaveLibrary): Promise<SaveLibrary> {
    if (!this.cloud) return local
    const response = await this.cloud.get([CLOUD_INDEX])
    const rawIndex = response[CLOUD_INDEX]
    if (rawIndex === undefined || rawIndex === null) {
      // First run on any device: publish the existing local archive. This only
      // happens when the cloud index is absent, so it cannot overwrite progress.
      for (const slot of local.slots) {
        if (!this.metadata.slots[slot.id]) this.metadata.slots[slot.id] = { baseRevision: 0, dirty: true, token: ++this.changeToken }
      }
      this.writeMetadata()
      if (!local.slots.length) {
        await this.cloud.set({ [CLOUD_INDEX]: { ...emptyIndex(), activeId: local.activeId } })
        this.setStatus('synced')
      } else {
        await this.flush()
      }
      return local
    }
    const index = validIndex(rawIndex)
    if (!index) throw new Error('云存档目录格式异常。')
    const keys = index.slots.map(entry => slotKey(entry.id))
    const cloudValues = keys.length ? await this.cloud.get(keys) : {}
    const library: SaveLibrary = { version: 1, slots: [...local.slots], ...(local.activeId ? { activeId: local.activeId } : {}) }

    for (const [id, deletedAt] of Object.entries(index.deleted)) {
      const localSlot = library.slots.find(slot => slot.id === id)
      const meta = this.metadata.slots[id]
      if (localSlot && meta?.dirty && localSlot.updatedAt > deletedAt) continue
      if (localSlot) library.slots = library.slots.filter(slot => slot.id !== id)
      delete this.metadata.slots[id]
      this.metadata.deleted[id] = Math.max(this.metadata.deleted[id] ?? 0, deletedAt)
    }

    for (const entry of index.slots) {
      const envelope = validEnvelope(cloudValues[slotKey(entry.id)])
      if (!envelope) continue
      const cloudSlot = envelope.slot
      const at = library.slots.findIndex(slot => slot.id === cloudSlot.id)
      const meta = this.metadata.slots[cloudSlot.id]
      if (at < 0) {
        if (library.slots.length < MAX_SAVE_SLOTS) {
          library.slots.push(cloudSlot)
          this.metadata.slots[cloudSlot.id] = { baseRevision: envelope.revision, dirty: false }
        }
        continue
      }
      const localSlot = library.slots[at]
      if (meta?.dirty) {
        if (meta.baseRevision !== envelope.revision) this.recordConflict(localSlot, cloudSlot, envelope.revision)
      } else if (!meta || envelope.revision > meta.baseRevision || cloudSlot.updatedAt > localSlot.updatedAt) {
        library.slots[at] = cloudSlot
        this.metadata.slots[cloudSlot.id] = { baseRevision: envelope.revision, dirty: false }
      }
    }

    const cloudIds = new Set(index.slots.map(entry => entry.id))
    for (const slot of library.slots) {
      if (!cloudIds.has(slot.id) && !this.conflicts.some(conflict => conflict.id === slot.id)) {
        const previous = this.metadata.slots[slot.id]
        this.metadata.slots[slot.id] = { baseRevision: previous?.baseRevision ?? 0, dirty: true, token: ++this.changeToken }
      }
    }
    if (!library.activeId) {
      const preferred = index.activeId && library.slots.some(slot => slot.id === index.activeId) ? index.activeId : undefined
      if (preferred) library.activeId = preferred
    }
    this.writeLibrary(library)
    this.writeMetadata()
    this.writeConflicts()
    await this.flush()
    return readSaveLibrary(this.store)
  }

  private recordConflict(local: SaveSlot, cloud: SaveSlot, cloudRevision: number) {
    this.conflicts = this.conflicts.filter(conflict => conflict.id !== local.id)
    this.conflicts.push({ id: local.id, local, cloud, cloudRevision })
  }

  create(name: string) {
    const slot = createSaveSlot(name, this.store)
    if (this.mode === 'toy') {
      this.metadata.slots[slot.id] = { baseRevision: 0, dirty: true, token: ++this.changeToken }
      delete this.metadata.deleted[slot.id]
      this.writeMetadata()
      this.schedule()
    }
    this.notify()
    return slot
  }

  import(raw: string, name: string) {
    if (this.mode === 'toy') throw new Error('Toy 版本使用云存档，不支持导入本机文件。')
    return importSaveSlot(raw, name, this.store)
  }

  load(id: string) {
    const loaded = loadSaveSlot(id, this.store)
    this.schedule()
    return loaded
  }

  persist(id: string, state: GameState, immediate = false) {
    persistSaveSlot(id, state, this.store)
    if (this.mode === 'toy' && !this.conflicts.some(conflict => conflict.id === id)) {
      const previous = this.metadata.slots[id]
      this.metadata.slots[id] = { baseRevision: previous?.baseRevision ?? 0, dirty: true, token: ++this.changeToken }
      this.writeMetadata()
      if (immediate) void this.flush()
      else this.schedule()
    }
    this.notify()
  }

  remove(id: string) {
    deleteSaveSlot(id, this.store)
    delete this.metadata.slots[id]
    this.metadata.deleted[id] = this.now()
    this.conflicts = this.conflicts.filter(conflict => conflict.id !== id)
    this.writeMetadata()
    this.writeConflicts()
    this.schedule()
    this.notify()
  }

  resolveConflict(id: string, choice: 'local' | 'cloud') {
    const conflict = this.conflicts.find(item => item.id === id)
    if (!conflict) return
    const library = readSaveLibrary(this.store)
    const at = library.slots.findIndex(slot => slot.id === id)
    if (at < 0) throw new Error('这份存档已不存在，无法处理同步冲突。')
    if (choice === 'cloud') {
      library.slots[at] = conflict.cloud
      this.metadata.slots[id] = { baseRevision: conflict.cloudRevision, dirty: false }
    } else {
      library.slots[at] = { ...library.slots[at], updatedAt: this.now() }
      this.metadata.slots[id] = { baseRevision: conflict.cloudRevision, dirty: true, token: ++this.changeToken }
    }
    this.writeLibrary(library)
    this.metadata.deleted[id] = this.now()
    delete this.metadata.deleted[id]
    this.writeMetadata()
    this.conflicts = this.conflicts.filter(item => item.id !== id)
    this.writeConflicts()
    if (choice === 'local') this.schedule()
    this.notify()
  }

  schedule() {
    if (this.mode !== 'toy' || !this.cloud || this.scheduled) return
    this.scheduled = true
    this.delay(() => {
      this.scheduled = false
      void this.flush()
    })
  }

  async flush() {
    if (this.mode !== 'toy' || !this.cloud) return
    if (this.flushing) return this.flushing
    this.flushing = this.performFlush().finally(() => { this.flushing = undefined })
    return this.flushing
  }

  private async performFlush() {
    if (!this.cloud) return
    this.setStatus('syncing')
    try {
      const response = await this.cloud.get([CLOUD_INDEX])
      const index = response[CLOUD_INDEX] === undefined ? emptyIndex() : validIndex(response[CLOUD_INDEX])
      if (!index) throw new Error('云存档目录格式异常。')
      const pendingWrites = Object.entries(this.metadata.slots)
        .filter(([id, slot]) => slot.dirty && !this.conflicts.some(conflict => conflict.id === id))
        .map(([id, slot]) => ({ id, token: slot.token }))
      const pendingIds = pendingWrites.map(item => item.id)
      const keys = pendingIds.map(slotKey)
      const current = keys.length ? await this.cloud.get(keys) : {}
      const writes: Record<string, unknown> = {}
      const applied: Array<{ id: string; revision: number; token?: number }> = []
      const deletedAtStart = { ...this.metadata.deleted }
      const local = readSaveLibrary(this.store)

      for (const id of pendingIds) {
        const slot = local.slots.find(item => item.id === id)
        const meta = this.metadata.slots[id]
        if (!slot || !meta) continue
        const remote = validEnvelope(current[slotKey(id)])
        if (remote && remote.revision !== meta.baseRevision) {
          this.recordConflict(slot, remote.slot, remote.revision)
          continue
        }
        const existingIndex = index.slots.find(entry => entry.id === id)
        if (!existingIndex && index.slots.length >= MAX_SAVE_SLOTS) {
          this.setStatus('pending', '云端三个存档位已满，本机新增存档将在删除空位后同步。')
          return
        }
        const revision = (remote?.revision ?? 0) + 1
        const envelope: CloudEnvelope = { version: 1, revision, slot }
        writes[slotKey(id)] = envelope
        index.slots = [...index.slots.filter(entry => entry.id !== id), indexEntry(slot, revision)]
        applied.push({ id, revision, token: pendingWrites.find(item => item.id === id)?.token })
      }

      for (const id of Object.keys(this.metadata.deleted)) {
        index.slots = index.slots.filter(entry => entry.id !== id)
        index.deleted[id] = Math.max(index.deleted[id] ?? 0, this.metadata.deleted[id])
      }
      index.activeId = local.activeId
      writes[CLOUD_INDEX] = index

      await this.cloud.set(writes)
      for (const item of applied) {
        const currentMeta = this.metadata.slots[item.id]
        // A player action may complete while this request is in flight. Keep
        // the newer local snapshot dirty for the following upload pass.
        if (currentMeta) {
          this.metadata.slots[item.id] = currentMeta.token === item.token
            ? { baseRevision: item.revision, dirty: false }
            : { ...currentMeta, baseRevision: item.revision, dirty: true }
        }
      }
      const deletedKeys = Object.keys(deletedAtStart).map(slotKey)
      if (deletedKeys.length) await this.cloud.remove(deletedKeys)
      for (const [id, deletedAt] of Object.entries(deletedAtStart)) {
        if (this.metadata.deleted[id] === deletedAt) delete this.metadata.deleted[id]
      }
      this.writeMetadata()
      this.writeConflicts()
      const pending = this.snapshot().pending
      this.setStatus(this.conflicts.length ? 'conflict' : pending ? 'pending' : 'synced', this.conflicts.length ? '发现另一设备保存的较新进度，请选择使用本机或云端版本。' : '')
      if (pending && !this.conflicts.length) this.schedule()
    } catch {
      this.setStatus('unavailable', 'Toy 云存档暂时不可用，进度已保存在本机，联网或回到页面后会重试。')
    }
  }
}
