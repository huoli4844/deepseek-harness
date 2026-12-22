/** Electron-native inactivity deadlines for updater checks, full downloads, and blockmap requests. */
import { createReadStream, createWriteStream } from 'node:fs'
import { rm } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { ElectronHttpExecutor } from 'electron-updater/out/electronHttpExecutor.js'
import type { ClientRequest, IncomingMessage } from 'electron'
import { decodeReleaseSplitUrl, type ReleaseSplitDownload } from '../release-feed.ts'

type DesktopDownloadOptions = Parameters<ElectronHttpExecutor['download']>[2]
type DesktopDownloadProgress = Parameters<NonNullable<DesktopDownloadOptions['onProgress']>>[0]

async function assembleSplitParts(parts: readonly string[], destination: string): Promise<void> {
  const output = createWriteStream(destination)
  try {
    for (const part of parts) {
      await pipeline(createReadStream(part), output, { end: false })
    }
    await new Promise<void>((resolve, reject) => {
      output.once('error', reject)
      output.once('finish', resolve)
      output.end()
    })
  } catch (error) {
    output.destroy()
    throw error
  }
}

/** Retains electron-updater transport and proxy handling while bounding silent connections. */
export class DesktopUpdateHttpExecutor extends ElectronHttpExecutor {
  /**
   * @param idleTimeoutMs - Maximum silence before headers or between response chunks, not a total download deadline.
   * @param proxyLogin - Existing updater login event forwarding.
   */
  constructor(private readonly idleTimeoutMs: number, proxyLogin?: ConstructorParameters<typeof ElectronHttpExecutor>[0]) {
    super(proxyLogin)
    if (!Number.isSafeInteger(idleTimeoutMs) || idleTimeoutMs < 1000 || idleTimeoutMs > 2_147_483_647) {
      throw new Error('desktop update: HTTP idle timeout must be an integer from 1000 through 2147483647')
    }
  }

  override async download(url: URL, destination: string, options: DesktopDownloadOptions): Promise<string> {
    const split = decodeReleaseSplitUrl(url)
    if (split === undefined) return super.download(url, destination, options)
    return this.downloadSplit(split, destination, options)
  }

  private async downloadSplit(split: ReleaseSplitDownload, destination: string, options: DesktopDownloadOptions): Promise<string> {
    const tempParts: string[] = []
    try {
      for (const [index, partUrl] of split.parts.entries()) {
        const partDestination = `${destination}.part-${String(index + 1)}`
        tempParts.push(partDestination)
        const onProgress = options.onProgress
        const partOptions: DesktopDownloadOptions = onProgress === undefined ? options : {
          ...options,
          onProgress: (progress: DesktopDownloadProgress) => {
            const fraction = progress.total > 0 ? progress.transferred / progress.total : progress.percent / 100
            const overall = Math.min(100, ((index + Math.min(1, Math.max(0, fraction))) / split.parts.length) * 100)
            onProgress({
              total: 100, delta: progress.delta, transferred: Math.round(overall), percent: overall,
              bytesPerSecond: progress.bytesPerSecond,
            })
          },
        }
        await super.download(new URL(partUrl), partDestination, partOptions)
        if (options.cancellationToken.cancelled) throw new Error('desktop update: split download cancelled')
      }
      await assembleSplitParts(tempParts, destination)
      return destination
    } catch (error) {
      await Promise.allSettled([rm(destination, { force: true })])
      throw error
    } finally {
      await Promise.allSettled(tempParts.map(part => rm(part, { force: true })))
    }
  }

  override addErrorAndTimeoutHandlers(request: ClientRequest, reject: (error: Error) => void): void {
    // The upstream socket timer is for Node HTTP; Electron ClientRequest has response/close events instead.
    super.addErrorAndTimeoutHandlers(request, reject, this.idleTimeoutMs)
    let response: IncomingMessage | undefined
    let timer: ReturnType<typeof setTimeout>
    const stop = (): void => {
      clearTimeout(timer)
      request.off('response', onResponse)
      request.off('abort', stop)
      request.off('error', stop)
      response?.off('data', refresh)
      response?.off('end', stop)
      response?.off('error', stop)
    }
    const refresh = (): void => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        stop()
        reject(Object.assign(new Error('Desktop update connection timed out'), { code: 'ETIMEDOUT' }))
        request.abort()
      }, this.idleTimeoutMs)
    }
    const onResponse = (incoming: IncomingMessage): void => {
      response = incoming
      response.on('data', refresh)
      response.once('end', stop)
      response.once('error', stop)
      refresh()
    }
    request.once('response', onResponse)
    // Electron 44 can emit writable close after finish, before response headers arrive.
    request.once('abort', stop)
    request.once('error', stop)
    refresh()
  }
}
