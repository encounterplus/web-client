import { Injectable, inject } from '@angular/core';
import { DataService } from 'src/app/shared/services/data.service';
import { FloatingWindowService } from './floating-window.service';
import { referenceWindow } from './windows';

/**
 * The version of the messages between the client and the pages it shows in floating windows, as
 * the sheet SDK (`ep.js`) speaks them.
 */
export const HOST_PROTOCOL = 1

/**
 * Told to each page a window loads: the client shows it and opens its reference links itself, and
 * throws the dice of the page's rolls (`dice`), which the page hands over (`encounterplus:dice`).
 */
export const HOST_MESSAGE = { type: 'encounterplus:host', version: HOST_PROTOCOL, dice: true } as const

/** A reference a page asks the client to open: a path on the app's server, and what to call it. */
export interface ReferenceToOpen {
  path: string
  title: string
}

/** Whether a message is a page saying it loaded, so the client tells it again that it is the host. */
export function isReadyMessage(data: unknown): boolean {
  return isRecord(data) && data['type'] == 'encounterplus:ready'
}

/**
 * The reference an `encounterplus:open` message asks for, when it is one the client opens: a path
 * on the app's server, never an address of its own (`//host`, a scheme), with a title.
 */
export function referenceToOpen(data: unknown): ReferenceToOpen | null {
  if (!isRecord(data) || data['type'] != 'encounterplus:open' || typeof data['version'] != 'number' || data['version'] < 1) {
    return null
  }
  const path = data['path']
  if (typeof path != 'string' || !/^\/(?![\/\\])/.test(path) || /[\u0000-\u001f\\]/.test(path)) {
    return null
  }
  const title = typeof data['title'] == 'string' && data['title'].trim() != '' ? data['title'].trim() : path
  return { path, title: title.slice(0, 200) }
}

/**
 * The content height an `encounterplus:size` message gives, which a page that loads the sheet SDK
 * posts once it has loaded: a positive number of CSS pixels, else `null`.
 */
export function contentHeightOf(data: unknown): number | null {
  if (!isRecord(data) || data['type'] != 'encounterplus:size' || typeof data['version'] != 'number' || data['version'] < 1) {
    return null
  }
  const height = data['height']
  return typeof height == 'number' && Number.isFinite(height) && height > 0 ? height : null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value == 'object' && value !== null && !Array.isArray(value)
}

/**
 * Opens the references that pages in floating windows ask for — a sheet's or a stat block's links
 * to items, spells, monsters, pages — each in a window of its own, as narrow as a stat block.
 *
 * The page decides which links are references (the sheet SDK, `ep.js`, which the app serves), and
 * the client trusts only pages on the app's origin, shown in its own frames: `IframeContentComponent`
 * checks where a message came from before handing it here.
 */
@Injectable({ providedIn: 'root' })
export class ReferenceLinks {
  private readonly data = inject(DataService)
  private readonly windows = inject(FloatingWindowService)

  /** The app's origin, which the pages it serves post from; `null` while the client knows no app. */
  appOrigin(): string | null {
    try {
      return new URL(this.data.baseURL).origin
    } catch {
      return null
    }
  }

  open(reference: ReferenceToOpen) {
    this.windows.open(referenceWindow(reference.path, reference.title, this.data.pageUrl(reference.path)))
  }
}
