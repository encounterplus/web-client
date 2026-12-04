import { ChangeDetectionStrategy, Component, ElementRef, inject, input, viewChild } from '@angular/core';
import { FloatingWindowRef } from './floating-window-ref';
import { HOST_MESSAGE, ReferenceLinks, contentHeightOf, isReadyMessage, referenceToOpen } from './reference-links';

/**
 * A floating window's content that is a page of its own, such as a character sheet or a stat block.
 *
 * Once the page navigated elsewhere, such as through a link in it, its window offers to take it back
 * to the address it opened with. Where it went can't be read when the page is on another origin,
 * only that it went: the frame loads again.
 *
 * Each page it loads is told the client is its host (`encounterplus:host`), and a page that loads
 * the sheet SDK then asks for its links to references instead of following them
 * (`encounterplus:open`), each opened in a window of its own. Only messages from this frame's page,
 * on the app's origin, are taken.
 *
 * The height of the first page it loads goes to its window, which may fit itself to it (a stat
 * block, not a sheet): measured here when the page is on this page's origin, else as the page's
 * own `encounterplus:size`, which the sheet SDK posts once it has loaded.
 */
@Component({
  selector: 'app-iframe-content',
  template: `<iframe #frame [src]="url() | safe: 'resourceUrl'" [title]="title()" (load)="onLoad()"></iframe>`,
  styles: [`
    :host { display: block; width: 100%; height: 100%; }
    iframe { display: block; width: 100%; height: 100%; border: 0; }
  `],
  host: { '(window:message)': 'onMessage($event)' },
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class IframeContentComponent {
  readonly url = input.required<string>()
  readonly title = input('')

  private readonly frame = viewChild.required<ElementRef<HTMLIFrameElement>>('frame')
  private readonly window = inject(FloatingWindowRef, { optional: true })
  private readonly references = inject(ReferenceLinks)

  /** Pages loaded since the address it opened with: past the first, it navigated elsewhere. */
  private loads = 0

  onLoad() {
    // a frame that has no address yet loads an empty page first, which isn't a page of its own
    if (this.frameAddress() == 'about:blank') {
      return
    }
    this.loads++
    this.window?.back.set(this.loads > 1 ? () => this.restart() : null)
    this.announce()
    if (this.loads == 1) {
      this.measure()
      this.window?.contentLoaded.set(true)
    }
  }

  /**
   * A message from the frame's page: one saying it loaded, which is told again that the client is
   * its host, since it may have missed that before its script ran, or a reference to open.
   */
  onMessage(event: MessageEvent) {
    const frame = this.frame().nativeElement.contentWindow
    const origin = this.references.appOrigin()
    if (!frame || event.source !== frame || !origin || event.origin !== origin) {
      return
    }
    if (isReadyMessage(event.data)) {
      this.announce()
      return
    }
    const height = contentHeightOf(event.data)
    if (height != null) {
      // the page it opened with only: a window fits itself to that, not to where links took it
      if (this.loads <= 1) {
        this.window?.contentHeight.set(height)
      }
      return
    }
    const reference = referenceToOpen(event.data)
    if (reference) {
      this.references.open(reference)
    }
  }

  /** Loads the address it opened with again: the next page it loads is where it started. */
  restart() {
    this.loads = 0
    this.window?.back.set(null)
    this.frame().nativeElement.src = this.url()
  }

  /**
   * Gives the window the height of the frame's page, once its fonts have loaded too, when it can be
   * read: on this page's origin. Its `<html>` element's height, as the sheet SDK measures it.
   */
  private measure() {
    let document: Document | null | undefined
    try {
      document = this.frame().nativeElement.contentDocument
    } catch {
      return
    }
    if (!document?.documentElement || !this.window) {
      return
    }
    const page = document
    Promise.resolve(page.fonts?.ready).catch(() => {}).then(() => {
      const height = Math.ceil(page.documentElement.getBoundingClientRect().height)
      // a page that went elsewhere meanwhile isn't the one it opened with
      if (height > 0 && this.loads == 1 && this.frame().nativeElement.contentDocument === page) {
        this.window?.contentHeight.set(height)
      }
    })
  }

  /** Tells the frame's page that the client is its host; it reaches the page only on the app's origin. */
  private announce() {
    const origin = this.references.appOrigin()
    if (!origin) {
      return
    }
    try {
      this.frame().nativeElement.contentWindow?.postMessage(HOST_MESSAGE, origin)
    } catch {
      // a frame being taken down
    }
  }

  /** The frame's page's address, when it can be read: only on this page's origin, or an empty page. */
  protected frameAddress(): string | null {
    try {
      return this.frame().nativeElement.contentWindow?.location.href ?? null
    } catch {
      return null
    }
  }
}
