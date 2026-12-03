/**
 * Última planilha aberta. Guarda só o "atalho" do arquivo (FileSystemFileHandle, Chrome/Edge) no
 * IndexedDB, nunca o conteúdo; ao voltar, o navegador pede permissão para ler de novo.
 */

interface ReadHandle extends FileSystemFileHandle {
  queryPermission(o: { mode: 'read' }): Promise<PermissionState>
  requestPermission(o: { mode: 'read' }): Promise<PermissionState>
}

type Picker = (o: {
  types: { description: string; accept: Record<string, string[]> }[]
  excludeAcceptAllOption?: boolean
}) => Promise<FileSystemFileHandle[]>

const picker = (globalThis as { showOpenFilePicker?: Picker }).showOpenFilePicker

/** O navegador permite lembrar o arquivo (File System Access API). */
export const canRemember = typeof picker === 'function' && typeof indexedDB !== 'undefined'

export interface Picked {
  file: File
  handle?: FileSystemFileHandle
}

/** Abre o seletor do sistema e devolve o arquivo com o atalho. `undefined` se cancelar. */
export async function pickFile(): Promise<Picked | undefined> {
  if (!picker) return undefined
  try {
    const [handle] = await picker({
      types: [
        {
          description: 'Planilha do Excel',
          accept: {
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
          },
        },
      ],
    })
    return { file: await handle.getFile(), handle }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return undefined
    throw err
  }
}

/** Atalho do arquivo arrastado. Tem de ser chamado durante o evento `drop`, antes de qualquer await. */
export function droppedHandle(e: DragEvent): Promise<FileSystemHandle | null> | undefined {
  const item = e.dataTransfer?.items[0] as
    | (DataTransferItem & { getAsFileSystemHandle?: () => Promise<FileSystemHandle | null> })
    | undefined
  return canRemember ? item?.getAsFileSystemHandle?.() : undefined
}

const DB = 'vitrine'
const STORE = 'recent'
const KEY = 'last'

function db(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => ok(req.result)
    req.onerror = () => fail(req.error)
  })
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) {
  const d = await db()
  try {
    return await new Promise<T>((ok, fail) => {
      const req = run(d.transaction(STORE, mode).objectStore(STORE))
      req.onsuccess = () => ok(req.result)
      req.onerror = () => fail(req.error)
    })
  } finally {
    d.close()
  }
}

export const saveRecent = (handle: FileSystemFileHandle) =>
  tx('readwrite', (s) => s.put(handle, KEY)).catch(() => undefined)

export const forgetRecent = () => {
  localStorage.removeItem(SCREEN_KEY)
  return tx('readwrite', (s) => s.delete(KEY)).catch(() => undefined)
}

export const loadRecent = (): Promise<FileSystemFileHandle | undefined> =>
  canRemember
    ? tx<FileSystemFileHandle | undefined>('readonly', (s) => s.get(KEY)).catch(() => undefined)
    : Promise.resolve(undefined)

/** Lê de novo o arquivo lembrado. Precisa vir de um clique: o navegador pode pedir permissão. */
export async function reopen(handle: FileSystemFileHandle): Promise<File | undefined> {
  const h = handle as ReadHandle
  if ((await h.queryPermission({ mode: 'read' })) !== 'granted') {
    if ((await h.requestPermission({ mode: 'read' })) !== 'granted') return undefined
  }
  return h.getFile()
}

/** Tela em que o usuário parou, por arquivo. */
export interface LastScreen {
  file: string
  sheet: string
  lo: number
}

const SCREEN_KEY = 'lastScreen'

export function loadLastScreen(file: string): LastScreen | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(SCREEN_KEY) ?? 'null') as LastScreen | null
    return v && v.file === file && typeof v.sheet === 'string' && typeof v.lo === 'number'
      ? v
      : undefined
  } catch {
    return undefined
  }
}

export const saveLastScreen = (v: LastScreen) => localStorage.setItem(SCREEN_KEY, JSON.stringify(v))
