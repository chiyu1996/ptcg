import { deflateRawSync, inflateRawSync } from 'node:zlib'

const LOCAL_HEADER = 0x04034b50
const CENTRAL_HEADER = 0x02014b50
const END_RECORD = 0x06054b50
const UTF8_FLAG = 0x0800

const crcTable = new Uint32Array(256)
for (let n = 0; n < 256; n += 1) {
  let value = n
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  crcTable[n] = value >>> 0
}

export function crc32(bytes) {
  let value = 0xffffffff
  for (const byte of bytes) value = crcTable[(value ^ byte) & 0xff] ^ (value >>> 8)
  return (value ^ 0xffffffff) >>> 0
}

function dosDate(date) {
  return ((Math.max(1980, date.getUTCFullYear()) - 1980) << 9) |
    ((date.getUTCMonth() + 1) << 5) | date.getUTCDate()
}

function dosTime(date) {
  return (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | Math.floor(date.getUTCSeconds() / 2)
}

function normalizeName(name) {
  return name.replaceAll('\\', '/').replace(/^\/+/, '')
}

/**
 * Writes a small standards-compliant ZIP without adding a runtime dependency.
 * Entries are sorted so identical builds produce the same member order.
 */
export function createZip(entries, modifiedAt = new Date('2020-01-01T00:00:00Z')) {
  const date = dosDate(modifiedAt)
  const time = dosTime(modifiedAt)
  const localParts = []
  const centralParts = []
  let localOffset = 0

  for (const entry of [...entries].sort((a, b) => a.name.localeCompare(b.name))) {
    const name = normalizeName(entry.name)
    const nameBytes = Buffer.from(name, 'utf8')
    const original = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data)
    const deflated = deflateRawSync(original, { level: 9 })
    const useDeflate = deflated.length < original.length
    const compressed = useDeflate ? deflated : original
    const checksum = crc32(original)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(LOCAL_HEADER, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(UTF8_FLAG, 6)
    local.writeUInt16LE(useDeflate ? 8 : 0, 8)
    local.writeUInt16LE(time, 10)
    local.writeUInt16LE(date, 12)
    local.writeUInt32LE(checksum, 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(original.length, 22)
    local.writeUInt16LE(nameBytes.length, 26)
    local.writeUInt16LE(0, 28)
    localParts.push(local, nameBytes, compressed)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(CENTRAL_HEADER, 0)
    central.writeUInt16LE(0x0314, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(UTF8_FLAG, 8)
    central.writeUInt16LE(useDeflate ? 8 : 0, 10)
    central.writeUInt16LE(time, 12)
    central.writeUInt16LE(date, 14)
    central.writeUInt32LE(checksum, 16)
    central.writeUInt32LE(compressed.length, 20)
    central.writeUInt32LE(original.length, 24)
    central.writeUInt16LE(nameBytes.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(localOffset, 42)
    centralParts.push(central, nameBytes)
    localOffset += local.length + nameBytes.length + compressed.length
  }

  const centralDirectory = Buffer.concat(centralParts)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(END_RECORD, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralDirectory.length, 12)
  end.writeUInt32LE(localOffset, 16)
  end.writeUInt16LE(0, 20)
  return Buffer.concat([...localParts, centralDirectory, end])
}

/** Reads the regular ZIP entries produced above and verifies size and CRC. */
export function readZip(bytes) {
  if (!Buffer.isBuffer(bytes)) bytes = Buffer.from(bytes)
  let endOffset = -1
  for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - 65557); offset -= 1) {
    if (bytes.readUInt32LE(offset) === END_RECORD) { endOffset = offset; break }
  }
  if (endOffset < 0) throw new Error('不是有效的 ZIP 文件。')
  const count = bytes.readUInt16LE(endOffset + 10)
  let offset = bytes.readUInt32LE(endOffset + 16)
  const entries = []
  for (let index = 0; index < count; index += 1) {
    if (bytes.readUInt32LE(offset) !== CENTRAL_HEADER) throw new Error('ZIP 中央目录损坏。')
    const method = bytes.readUInt16LE(offset + 10)
    const checksum = bytes.readUInt32LE(offset + 16)
    const compressedSize = bytes.readUInt32LE(offset + 20)
    const size = bytes.readUInt32LE(offset + 24)
    const nameSize = bytes.readUInt16LE(offset + 28)
    const extraSize = bytes.readUInt16LE(offset + 30)
    const commentSize = bytes.readUInt16LE(offset + 32)
    const localOffset = bytes.readUInt32LE(offset + 42)
    const name = bytes.subarray(offset + 46, offset + 46 + nameSize).toString('utf8')
    if (bytes.readUInt32LE(localOffset) !== LOCAL_HEADER) throw new Error(`ZIP 条目头损坏：${name}`)
    const localNameSize = bytes.readUInt16LE(localOffset + 26)
    const localExtraSize = bytes.readUInt16LE(localOffset + 28)
    const dataOffset = localOffset + 30 + localNameSize + localExtraSize
    const compressed = bytes.subarray(dataOffset, dataOffset + compressedSize)
    const data = method === 0 ? compressed : method === 8 ? inflateRawSync(compressed) : null
    if (!data) throw new Error(`不支持的 ZIP 压缩方式：${method}`)
    if (data.length !== size || crc32(data) !== checksum) throw new Error(`ZIP 条目校验失败：${name}`)
    entries.push({ name, data, size, compressedSize })
    offset += 46 + nameSize + extraSize + commentSize
  }
  return entries
}
