import type { Bytes, Zip, ZipEntry, ZipInput } from './types.ts'

// ---------- leitura de .zip sem carregar o arquivo inteiro na memória ----------
export async function openZip(file: Blob): Promise<Zip> {
  const tail = new Uint8Array(await file.slice(Math.max(0, file.size - 65557)).arrayBuffer())
  let i = tail.length - 22
  while (
    i >= 0 &&
    !(tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 5 && tail[i + 3] === 6)
  )
    i--
  if (i < 0) throw new Error('não parece um .xlsx válido')
  const eocd = new DataView(tail.buffer, i)
  const count = eocd.getUint16(10, true)
  const cdSize = eocd.getUint32(12, true)
  const cdOff = eocd.getUint32(16, true)
  const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer())
  const entries = new Map<string, ZipEntry>()
  const dec = new TextDecoder()
  for (let k = 0, p = 0; k < count; k++) {
    const nl = cd.getUint16(p + 28, true)
    const el = cd.getUint16(p + 30, true)
    const cl = cd.getUint16(p + 32, true)
    entries.set(dec.decode(new Uint8Array(cd.buffer, p + 46, nl)), {
      method: cd.getUint16(p + 10, true),
      csize: cd.getUint32(p + 20, true),
      off: cd.getUint32(p + 42, true),
    })
    p += 46 + nl + el + cl
  }

  async function bytes(name: string): Promise<Bytes> {
    const e = entries.get(name)
    if (!e) throw new Error(`parte faltando no arquivo: ${name}`)
    const h = new DataView(await file.slice(e.off, e.off + 30).arrayBuffer())
    const start = e.off + 30 + h.getUint16(26, true) + h.getUint16(28, true)
    const blob = file.slice(start, start + e.csize)
    if (e.method === 0) return new Uint8Array(await blob.arrayBuffer())
    return new Uint8Array(
      await new Response(
        blob.stream().pipeThrough(new DecompressionStream('deflate-raw')),
      ).arrayBuffer(),
    )
  }

  return {
    entries,
    bytes,
    has: (n) => entries.has(n),
    text: async (n) => dec.decode(await bytes(n)),
  }
}

// ---------- escrita de .zip ----------
const CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(b: Bytes): number {
  let c = ~0
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8)
  return ~c >>> 0
}

export async function makeZip(files: ZipInput[]): Promise<Blob> {
  const enc = new TextEncoder()
  const parts: BlobPart[] = []
  const central: (DataView<ArrayBuffer> | Bytes)[] = []
  let off = 0
  for (const f of files) {
    const name = enc.encode(f.name)
    const crc = crc32(f.data)
    const method = f.store ? 0 : 8
    const data = f.store
      ? f.data
      : new Uint8Array(
          await new Response(
            new Blob([f.data]).stream().pipeThrough(new CompressionStream('deflate-raw')),
          ).arrayBuffer(),
        )
    const h = new DataView(new ArrayBuffer(30))
    h.setUint32(0, 0x04034b50, true)
    h.setUint16(4, 20, true)
    h.setUint16(6, 0x800, true)
    h.setUint16(8, method, true)
    h.setUint16(12, 0x21, true)
    h.setUint32(14, crc, true)
    h.setUint32(18, data.length, true)
    h.setUint32(22, f.data.length, true)
    h.setUint16(26, name.length, true)
    const c = new DataView(new ArrayBuffer(46))
    c.setUint32(0, 0x02014b50, true)
    c.setUint16(4, 20, true)
    c.setUint16(6, 20, true)
    c.setUint16(8, 0x800, true)
    c.setUint16(10, method, true)
    c.setUint16(14, 0x21, true)
    c.setUint32(16, crc, true)
    c.setUint32(20, data.length, true)
    c.setUint32(24, f.data.length, true)
    c.setUint16(28, name.length, true)
    c.setUint32(42, off, true)
    parts.push(h, name, data)
    central.push(c, name)
    off += 30 + name.length + data.length
  }
  const cdSize = central.reduce((s, x) => s + x.byteLength, 0)
  const e = new DataView(new ArrayBuffer(22))
  e.setUint32(0, 0x06054b50, true)
  e.setUint16(8, files.length, true)
  e.setUint16(10, files.length, true)
  e.setUint32(12, cdSize, true)
  e.setUint32(16, off, true)
  return new Blob([...parts, ...central, e], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}
