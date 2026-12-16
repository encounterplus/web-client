import { ChangeDetectionStrategy, Component, ElementRef, inject, input, viewChild } from '@angular/core';
import { FloatingWindowRef } from './floating-window-ref';
import { HOST_MESSAGE, HOST_PROTOCOL, ReferenceLinks, contentHeightOf, isReadyMessage, referenceToOpen } from './reference-links';
import { DiceHandoff, diceHandoff, diceLanded } from './dice-handoff';
import { DiceService } from 'src/app/shared/services/dice.service';
import { DataService } from 'src/app/shared/services/data.service';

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
 *
 * A page's rolls are thrown over the whole client, not within the frame: the page hands each roll
 * over (`encounterplus:dice`), and is answered once its dice have landed
 * (`encounterplus:diceLanded`), the roll's message held back from the log until then.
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
  private readonly dice = inject(DiceService)
  private readonly data = inject(DataService)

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
    const handoff = diceHandoff(event.data)
    if (handoff) {
      void this.throwDice(handoff, frame, origin)
      return
    }
    const reference = referenceToOpen(event.data)
    if (reference) {
      this.references.open(reference)
    }
  }

  /** Throws a page's roll, as this browser's own, and tells the page once the dice have landed. */
  private async throwDice(handoff: DiceHandoff, frame: Window, origin: string) {
    const state = this.data.state
    const animated = await this.dice.throwOwn(handoff.roll, handoff.messageId, state.userColor, state.runMode)
    try {
      frame.postMessage(diceLanded(handoff.id, animated, HOST_PROTOCOL), origin)
    } catch {
      // the window closed meanwhile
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
