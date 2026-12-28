/**
 * Prepare Windows NSIS installer resources on macOS by cross-compiling the x86 GDI+ helper with clang-cl/lld
 * and converting the installer artwork to 24-bit BMP.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { inflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { windowsCrossCompilerEnvironment } from './native-package-builds.mjs'

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const installerRoot = join(appRoot, 'installer')

/** Run one toolchain process and fail with its status. */
function execute(command, args, options) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${command} failed with status ${String(result.status ?? result.signal)}`)
}

/** Decode the 8-bit RGB/RGBA non-interlaced PNG artwork used by the installer. */
function decodePng(path) {
  const bytes = readFileSync(path)
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  if (!bytes.subarray(0, 8).equals(signature)) throw new Error(`${path}: not a PNG file`)
  let offset = 8
  let width = 0
  let height = 0
  let colorType = 0
  const idat = []
  while (offset < bytes.length) {
    const length = bytes.readUInt32BE(offset)
    const type = bytes.toString('ascii', offset + 4, offset + 8)
    const data = bytes.subarray(offset + 8, offset + 8 + length)
    offset += length + 12
    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      const bitDepth = data[8]
      colorType = data[9]
      const compression = data[10]
      const filter = data[11]
      const interlace = data[12]
      if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2) || compression !== 0 || filter !== 0 || interlace !== 0) {
        throw new Error(`${path}: unsupported PNG format`)
      }
    } else if (type === 'IDAT') idat.push(data)
    else if (type === 'IEND') break
  }
  if (width <= 0 || height <= 0) throw new Error(`${path}: missing PNG dimensions`)
  const channels = colorType === 6 ? 4 : 3
  const stride = width * channels
  const raw = inflateSync(Buffer.concat(idat))
  const pixels = Buffer.alloc(width * height * 4)
  let previous = Buffer.alloc(stride)
  let position = 0
  for (let y = 0; y < height; y += 1) {
    const filter = raw[position]
    position += 1
    const row = raw.subarray(position, position + stride)
    position += stride
    const current = Buffer.alloc(stride)
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? current[x - channels] : 0
      const up = previous[x]
      const upLeft = x >= channels ? previous[x - channels] : 0
      let predictor = 0
      if (filter === 1) predictor = left
      else if (filter === 2) predictor = up
      else if (filter === 3) predictor = (left + up) >> 1
      else if (filter === 4) {
        const estimate = left + up - upLeft
        const pa = Math.abs(estimate - left)
        const pb = Math.abs(estimate - up)
        const pc = Math.abs(estimate - upLeft)
        predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft
      } else if (filter !== 0) throw new Error(`${path}: unsupported PNG filter ${String(filter)}`)
      current[x] = (row[x] + predictor) & 0xff
    }
    for (let x = 0; x < width; x += 1) {
      const source = x * channels
      const target = (y * width + x) * 4
      pixels[target] = current[source]
      pixels[target + 1] = current[source + 1]
      pixels[target + 2] = current[source + 2]
      pixels[target + 3] = channels === 4 ? current[source + 3] : 255
    }
    previous = current
  }
  return { width, height, pixels }
}

/** Composite the PNG over its installer background and write a bottom-up 24-bit BMP. */
function convertPngToBmp(source, destination, background) {
  const { width, height, pixels } = decodePng(source)
  const rowSize = Math.ceil((width * 3) / 4) * 4
  const imageSize = rowSize * height
  const bitmap = Buffer.alloc(54 + imageSize)
  bitmap.write('BM', 0, 'ascii')
  bitmap.writeUInt32LE(54 + imageSize, 2)
  bitmap.writeUInt32LE(54, 10)
  bitmap.writeUInt32LE(40, 14)
  bitmap.writeInt32LE(width, 18)
  bitmap.writeInt32LE(height, 22)
  bitmap.writeUInt16LE(1, 26)
  bitmap.writeUInt16LE(24, 28)
  bitmap.writeUInt32LE(0, 30)
  bitmap.writeUInt32LE(imageSize, 34)
  for (let y = 0; y < height; y += 1) {
    const output = 54 + (height - 1 - y) * rowSize
    for (let x = 0; x < width; x += 1) {
      const sourceOffset = (y * width + x) * 4
      const alpha = pixels[sourceOffset + 3] / 255
      const red = Math.round(pixels[sourceOffset] * alpha + background[0] * (1 - alpha))
      const green = Math.round(pixels[sourceOffset + 1] * alpha + background[1] * (1 - alpha))
      const blue = Math.round(pixels[sourceOffset + 2] * alpha + background[2] * (1 - alpha))
      bitmap[output + x * 3] = blue
      bitmap[output + x * 3 + 1] = green
      bitmap[output + x * 3 + 2] = red
    }
  }
  writeFileSync(destination, bitmap)
}

const { values } = parseArgs({ options: { output: { type: 'string' } } })
if (values.output === undefined) throw new Error('prepare-windows-installer-cross: --output is required')
const output = resolve(values.output)
mkdirSync(output, { recursive: true })
const environment = windowsCrossCompilerEnvironment('x86', process.env)
const object = join(output, 'window-frame.obj')
const library = join(output, 'window-frame.lib')
const helper = join(output, 'window-frame.dll')
execute('cl', [
  '/nologo', '/utf-8', '/LD', '/MT', '/O1', '/W4', '/WX', '-Wno-missing-field-initializers', '/EHsc',
  'window-frame.cpp', `/Fo${object}`,
  '/link', `/OUT:${helper}`, `/IMPLIB:${library}`, '/MACHINE:X86',
  'user32.lib', 'gdi32.lib', 'comdlg32.lib', 'comctl32.lib', 'dwmapi.lib', 'gdiplus.lib',
  'ole32.lib', 'shell32.lib', 'uuid.lib', 'advapi32.lib',
], { cwd: installerRoot, env: environment })
for (const asset of ['brand', 'brand-2x', 'brand-dark', 'brand-dark-2x', 'uninstaller-sidebar']) {
  const background = asset.includes('dark') ? [21, 21, 23] : [255, 255, 255]
  convertPngToBmp(join(installerRoot, 'assets', `${asset}.png`), join(output, `${asset}.bmp`), background)
}
console.log(`Prepared native installer resources: ${output}`)
