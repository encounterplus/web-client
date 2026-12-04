import { Injectable, signal } from '@angular/core';

/**
 * What a floating window's content can ask of its window, found through Angular's injector: each
 * window provides its own.
 */
@Injectable()
export class FloatingWindowRef {
  /**
   * Takes the content back to where it started, such as a sheet after a link in it was followed;
   * the title bar offers it while it is set.
   */
  readonly back = signal<(() => void) | null>(null)

  /**
   * The height of the content's page once it has loaded, in CSS pixels, which a window that fits
   * its content takes once; `null` until the content knows it.
   */
  readonly contentHeight = signal<number | null>(null)

  /**
   * Whether the content's page has loaded, after which a window waiting for its height waits only
   * a moment more: a page that tells none won't.
   */
  readonly contentLoaded = signal(false)
}
