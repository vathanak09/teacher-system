import { get, ref } from 'firebase/database';
import { studentRtdb } from '@/lib/firebaseClient';

export type R2HomeworkSyncStatus = 'idle' | 'loading' | 'saving' | 'saved' | 'error';

export interface R2HomeworkSyncState {
  status: R2HomeworkSyncStatus;
  error?: string;
  lastSyncedAt?: string;
}

type ItemsListener = (items: Record<string, unknown>[]) => void;
type SyncListener = (state: R2HomeworkSyncState) => void;

const API_URL = '/api/r2/homework';
const CHANNEL_NAME = 'bsis_homework_r2_db_v1';
const LEGACY_RTDB_COLLECTION = 'classStudentTaskTrackers';

class HomeworkR2DatabaseService {
  private items: Record<string, unknown>[] = [];
  private loaded = false;
  private inflightFetch: Promise<Record<string, unknown>[]> | null = null;
  private pendingWrites = 0;
  private migrationAttempted = false;
  private listeners = new Set<ItemsListener>();
  private syncListeners = new Set<SyncListener>();
  private syncState: R2HomeworkSyncState = { status: 'idle' };
  private pollTimer: number | null = null;
  private channel: BroadcastChannel | null = null;
  private focusHandlerAttached = false;
  private savedTimer: number | null = null;

  private ensureBrowserChannels() {
    if (typeof window === 'undefined') return;
    if (!this.channel && typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = (evt) => {
          const msg = evt?.data;
          if (msg && msg.type === 'sync' && Array.isArray(msg.items)) {
            this.items = msg.items;
            this.loaded = true;
            this.emitItems();
          } else if (msg && msg.type === 'refresh') {
            void this.refresh();
          }
        };
      } catch {
        // BroadcastChannel optional
      }
    }
    if (!this.focusHandlerAttached) {
      this.focusHandlerAttached = true;
      window.addEventListener('focus', () => {
        if (this.listeners.size > 0) {
          void this.refresh();
        }
      });
    }
  }

  private broadcastSync(items: Record<string, unknown>[]) {
    try {
      this.channel?.postMessage({ type: 'sync', items });
    } catch {
      // ignore clone errors
    }
  }

  private setSyncState(next: R2HomeworkSyncState) {
    this.syncState = next;
    if (typeof window !== 'undefined' && this.savedTimer !== null) {
      window.clearTimeout(this.savedTimer);
      this.savedTimer = null;
    }
    if (next.status === 'saved' && typeof window !== 'undefined') {
      this.savedTimer = window.setTimeout(() => {
        if (this.syncState.status === 'saved') {
          this.syncState = { ...this.syncState, status: 'idle' };
          this.syncListeners.forEach((cb) => cb(this.syncState));
        }
      }, 2600);
    }
    this.syncListeners.forEach((cb) => cb(this.syncState));
  }

  private emitItems() {
    const snapshot = [...this.items];
    this.listeners.forEach((cb) => cb(snapshot));
  }

  private startPollingIfNeeded() {
    if (typeof window === 'undefined') return;
    if (this.pollTimer !== null || this.listeners.size === 0) return;
    this.pollTimer = window.setInterval(() => {
      if (this.listeners.size === 0) {
        this.stopPolling();
        return;
      }
      void this.refresh();
    }, 25000);
  }

  private stopPolling() {
    if (typeof window !== 'undefined' && this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async runLegacyRtdbMigrationOnce(): Promise<Record<string, unknown>[] | null> {
    if (this.migrationAttempted || typeof window === 'undefined') return null;
    this.migrationAttempted = true;
    try {
      const snap = await get(ref(studentRtdb, LEGACY_RTDB_COLLECTION));
      const legacyRecords: Record<string, unknown>[] = [];
      if (snap.exists()) {
        snap.forEach((child) => {
          const val = child.val();
          if (val && typeof val === 'object') {
            legacyRecords.push({ ...val, id: String(child.key || val.id || '') });
          }
        });
      }

      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          records: legacyRecords,
          markRtdbMigrated: true,
          skipIfExists: true,
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return Array.isArray(data?.items) ? data.items : null;
    } catch (err) {
      console.warn('Legacy RTDB -> R2 migration skipped:', err);
      return null;
    }
  }

  async refresh(forceRebuild = false): Promise<Record<string, unknown>[]> {
    if (typeof window === 'undefined') return [];
    if (this.pendingWrites > 0 && !forceRebuild) return [...this.items];
    if (this.inflightFetch && !forceRebuild) return this.inflightFetch;

    const task = (async () => {
      if (!this.loaded) {
        this.setSyncState({ ...this.syncState, status: 'loading' });
      }
      try {
        const res = await fetch(`${API_URL}${forceRebuild ? '?rebuild=1' : ''}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'មិនអាចភ្ជាប់ Cloudflare R2 Database បានទេ');
        }
        let nextItems: Record<string, unknown>[] = Array.isArray(data?.items) ? data.items : [];

        if (data?.migratedFromRtdb === false) {
          const migratedItems = await this.runLegacyRtdbMigrationOnce();
          if (migratedItems) {
            nextItems = migratedItems;
          }
        }

        if (this.pendingWrites === 0) {
          this.items = nextItems;
          this.loaded = true;
          this.setSyncState({
            status: 'idle',
            lastSyncedAt: new Date().toISOString(),
          });
          this.emitItems();
        }
        return [...this.items];
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Cloudflare R2 sync error';
        this.setSyncState({ ...this.syncState, status: 'error', error: msg });
        if (!this.loaded) {
          this.loaded = true;
          this.emitItems();
        }
        return [...this.items];
      } finally {
        this.inflightFetch = null;
      }
    })();

    this.inflightFetch = task;
    return task;
  }

  getSnapshot(): Record<string, unknown>[] {
    return [...this.items];
  }

  getSyncState(): R2HomeworkSyncState {
    return this.syncState;
  }

  subscribeAll(callback: ItemsListener): () => void {
    this.ensureBrowserChannels();
    this.listeners.add(callback);
    this.startPollingIfNeeded();

    if (this.loaded) {
      callback([...this.items]);
    }
    void this.refresh();

    return () => {
      this.listeners.delete(callback);
      if (this.listeners.size === 0) {
        this.stopPolling();
      }
    };
  }

  subscribeSyncState(callback: SyncListener): () => void {
    this.syncListeners.add(callback);
    callback(this.syncState);
    return () => {
      this.syncListeners.delete(callback);
    };
  }

  async addBatch(records: Record<string, unknown>[]): Promise<Record<string, unknown>[]> {
    if (!records || records.length === 0) return [];
    const nowIso = new Date().toISOString();
    const prepared = records.map((rec) => {
      const id =
        String(rec.id || '').trim() ||
        `hw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      return {
        ...rec,
        id,
        createdAt: String(rec.createdAt || nowIso),
        updatedAt: String(rec.updatedAt || nowIso),
      };
    });

    this.pendingWrites += 1;
    this.setSyncState({ ...this.syncState, status: 'saving' });
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ records: prepared }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'មិនអាចរក្សាទុកចូល Cloudflare R2 បានទេ');
      }
      if (this.pendingWrites === 1 && Array.isArray(data?.items)) {
        this.items = data.items;
        this.loaded = true;
        this.emitItems();
        this.broadcastSync(this.items);
      }
      this.setSyncState({ status: 'saved', lastSyncedAt: new Date().toISOString() });
      return Array.isArray(data?.saved) ? data.saved : prepared;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save to R2 failed';
      this.setSyncState({ ...this.syncState, status: 'error', error: msg });
      throw err;
    } finally {
      this.pendingWrites = Math.max(0, this.pendingWrites - 1);
    }
  }

  async add(record: Record<string, unknown>): Promise<string> {
    const saved = await this.addBatch([record]);
    return String(saved[0]?.id || record.id || '');
  }

  async update(id: string, patch: Record<string, unknown>): Promise<void> {
    if (!id) return;
    const prevItems = this.items;
    const nowIso = new Date().toISOString();
    const nextPatch = { ...patch, updatedAt: String(patch.updatedAt || nowIso) };

    // Optimistic UI update so checkboxes feel instantaneous
    this.items = this.items.map((it) =>
      String(it.id) === id ? { ...it, ...nextPatch, id } : it
    );
    this.emitItems();
    this.pendingWrites += 1;
    this.setSyncState({ ...this.syncState, status: 'saving' });

    try {
      const res = await fetch(API_URL, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, patch: nextPatch }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'មិនអាចកែប្រែទិន្នន័យក្នុង Cloudflare R2 បានទេ');
      }
      if (this.pendingWrites === 1 && Array.isArray(data?.items)) {
        this.items = data.items;
        this.loaded = true;
        this.emitItems();
        this.broadcastSync(this.items);
      }
      this.setSyncState({ status: 'saved', lastSyncedAt: new Date().toISOString() });
    } catch (err: unknown) {
      if (this.pendingWrites === 1) {
        this.items = prevItems;
        this.emitItems();
      }
      const msg = err instanceof Error ? err.message : 'Update in R2 failed';
      this.setSyncState({ ...this.syncState, status: 'error', error: msg });
      throw err;
    } finally {
      this.pendingWrites = Math.max(0, this.pendingWrites - 1);
    }
  }

  async delete(id: string): Promise<void> {
    if (!id) return;
    const prevItems = this.items;
    this.items = this.items.filter((it) => String(it.id) !== id);
    this.emitItems();
    this.pendingWrites += 1;
    this.setSyncState({ ...this.syncState, status: 'saving' });

    try {
      const res = await fetch(`${API_URL}?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'មិនអាចលុបពី Cloudflare R2 បានទេ');
      }
      if (this.pendingWrites === 1 && Array.isArray(data?.items)) {
        this.items = data.items;
        this.loaded = true;
        this.emitItems();
        this.broadcastSync(this.items);
      }
      this.setSyncState({ status: 'saved', lastSyncedAt: new Date().toISOString() });
    } catch (err: unknown) {
      if (this.pendingWrites === 1) {
        this.items = prevItems;
        this.emitItems();
      }
      const msg = err instanceof Error ? err.message : 'Delete in R2 failed';
      this.setSyncState({ ...this.syncState, status: 'error', error: msg });
      throw err;
    } finally {
      this.pendingWrites = Math.max(0, this.pendingWrites - 1);
    }
  }
}

export const homeworkR2Service = new HomeworkR2DatabaseService();
