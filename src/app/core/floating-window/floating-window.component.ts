import { ChangeDetectionStrategy, Component, computed, effect, input, signal, untracked } from '@angular/core';
import { FloatingWindowRef } from './floating-window-ref';
import { FloatingWindowService, MIN_HEIGHT, MIN_WIDTH, WindowRect, WindowState } from './floating-window.service';

/** How far, in pixels, a press on the title bar can wander and still be a tap rather than a drag. */
export const TAP_SLOP = 6
/** How soon a second tap on the title bar must follow the first to be a double tap, in milliseconds. */
export const DOUBLE_TAP_TIME = 350
/** How close a second tap must land to the first to be a double tap, in pixels. */
export const DOUBLE_TAP_SLOP = 24
/** How long a window waits, hidden, for its content's height before it shows anyway, in milliseconds. */
export const FIT_WAIT = 1500
/** How long it waits once its content's page has loaded, which tells its height at once if ever. */
export const FIT_GRACE = 300

/** Which edges a resize handle moves: `n`, `s`, `e`, `w`, or a corner such as `se`. */
export type ResizeEdges = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

interface Gesture {
  pointerId: number
  startX: number
  startY: number
  start: WindowRect
  /** `move`, or the edges a resize moves. */
  mode: 'move' | ResizeEdges
  /** Whether the pointer went past `TAP_SLOP`: a tap until it does, and a window doesn't move for a tap. */
  moved: boolean
}

/**
 * One floating window: a title bar to drag it by, with a link to open its content in a tab of its
 * own and a close button, its content, and handles on its edges and corners to resize it.
 * Double-tapping the title bar fills the page with it, and again brings it back to its default size.
 * One that fits its content stays hidden until it has, or until it gave up waiting for the height.
 *
 * While a pointer drags or resizes it, the window follows locally and tells the service where it
 * ended up only when the pointer lets go. Only the window in front takes pointers in its content:
 * a click elsewhere in another window brings that one forward first, because a click inside an
 * iframe never reaches the page.
 */
@Component({
  selector: 'app-floating-window',
  templateUrl: './floating-window.component.html',
  styleUrls: ['./floating-window.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
  // the content finds its window through this, such as to offer going back
  providers: [FloatingWindowRef],
  host: {
    'role': 'dialog',
    '[attr.aria-label]': 'win().title',
    '[attr.data-window-key]': 'win().key',
    '[class.front]': 'front()',
    '[class.compact]': 'compact()',
    '[class.maximized]': 'win().maximized',
    '[class.interacting]': 'live() !== null',
    '[class.fitting]': 'fitting()',
    '[style.left.px]': 'filled() ? null : rect().x',
    '[style.top.px]': 'filled() ? null : rect().y',
    '[style.width.px]': 'filled() ? null : rect().width',
    '[style.height.px]': 'filled() ? null : rect().height',
    '[style.z-index]': 'win().z',
    '(pointerdown)': 'bringToFront()',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerUp($event)',
    '(pointercancel)': 'onPointerUp($event)',
    // the browser can take the pointer away without either, and a gesture left open blocks the next
    '(lostpointercapture)': 'onPointerUp($event)',
  },
})
export class FloatingWindowComponent {
  readonly win = input.required<WindowState>()

  readonly edges: ResizeEdges[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']

  /** Where the window is while a pointer drags or resizes it; `null` otherwise. */
  readonly live = signal<WindowRect | null>(null)

  readonly rect = computed<WindowRect>(() => {
    const { x, y, width, height } = this.win()
    return this.live() ?? { x, y, width, height }
  })

  readonly front = computed(() => this.windows.front() == this.win().key)
  readonly compact = this.windows.compact
  /** Whether it fills the page, on a phone or maximized, where it neither moves nor resizes. */
  readonly filled = computed(() => this.compact() || !!this.win().maximized)

  /** Whether it waits for its content's height, which hides it unless it fills the page anyway. */
  private readonly waitsToFit = computed(() => !!this.win().fitsContent)
  readonly fitting = computed(() => this.waitsToFit() && !this.filled())

  private gesture: Gesture | null = null
  private lastTap: { time: number, x: number, y: number } | null = null

  constructor(private windows: FloatingWindowService, public ref: FloatingWindowRef) {
    // the service fits it only if it fits its content, and only once
    effect(() => {
      const height = this.ref.contentHeight()
      if (height != null) {
        untracked(() => this.windows.fitContent(this.win().key, height))
      }
    })
    // shown anyway when no height comes: a moment after its page loaded, or after a while at most
    effect(onCleanup => {
      if (!this.waitsToFit()) {
        return
      }
      const timer = setTimeout(() => this.windows.stopFitting(untracked(this.win).key), this.ref.contentLoaded() ? FIT_GRACE : FIT_WAIT)
      onCleanup(() => clearTimeout(timer))
    })
  }

  bringToFront() {
    this.windows.focus(this.win().key)
  }

  close() {
    this.windows.close(this.win().key)
  }

  /** Starts dragging by the title bar, unless the pointer went down on one of its buttons. */
  startMove(event: PointerEvent) {
    if ((event.target as Element).closest('a, button')) {
      return
    }
    this.begin(event, 'move')
  }

  startResize(event: PointerEvent, edges: ResizeEdges) {
    this.begin(event, edges)
  }

  onPointerMove(event: PointerEvent) {
    const gesture = this.gesture
    if (!gesture || event.pointerId != gesture.pointerId) {
      return
    }
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY
    if (!gesture.moved && Math.hypot(dx, dy) <= TAP_SLOP) {
      return
    }
    gesture.moved = true
    if (this.filled()) {
      // only taps: a window that fills the page stays put
      return
    }
    const next = gesture.mode == 'move'
      ? { ...gesture.start, x: gesture.start.x + dx, y: gesture.start.y + dy }
      : resized(gesture.start, gesture.mode, dx, dy)
    this.live.set(this.windows.clamp(next))
  }

  onPointerUp(event: PointerEvent) {
    const gesture = this.gesture
    if (!gesture || event.pointerId != gesture.pointerId) {
      return
    }
    this.gesture = null
    const rect = this.live()
    this.live.set(null)
    if (gesture.moved) {
      if (rect && !this.filled()) {
        this.windows.move(this.win().key, rect)
      }
    } else if (gesture.mode == 'move' && event.type == 'pointerup') {
      this.titleTapped(event)
    }
  }

  /** A tap on the title bar: the second of two in quick succession fills the page, or stops filling it. */
  private titleTapped(event: PointerEvent) {
    const now = Date.now()
    const last = this.lastTap
    if (last && now - last.time <= DOUBLE_TAP_TIME && Math.hypot(event.clientX - last.x, event.clientY - last.y) <= DOUBLE_TAP_SLOP) {
      this.lastTap = null
      this.windows.toggleMaximized(this.win().key)
    } else {
      this.lastTap = { time: now, x: event.clientX, y: event.clientY }
    }
  }

  private begin(event: PointerEvent, mode: Gesture['mode']) {
    // on a phone a window always fills the page; a maximized one only takes taps on its title bar
    if (event.button != 0 || this.compact() || this.gesture || (this.win().maximized && mode != 'move')) {
      return
    }
    // the element keeps getting the pointer's events wherever it goes, iframes included, and they
    // bubble up to this component's listeners
    try {
      (event.currentTarget as Element).setPointerCapture(event.pointerId)
    } catch {
      // a pointer that is already gone: the gesture ends with its pointerup or pointercancel
    }
    this.gesture = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, start: this.rect(), mode, moved: false }
    this.live.set(this.rect())
    event.preventDefault()
  }
}

/** A rectangle resized by dragging the given edges by a distance, no smaller than a window can be. */
export function resized(start: WindowRect, edges: ResizeEdges, dx: number, dy: number): WindowRect {
  let { x, y, width, height } = start
  if (edges.includes('e')) {
    width = Math.max(MIN_WIDTH, start.width + dx)
  }
  if (edges.includes('w')) {
    width = Math.max(MIN_WIDTH, start.width - dx)
    x = start.x + start.width - width
  }
  if (edges.includes('s')) {
    height = Math.max(MIN_HEIGHT, start.height + dy)
  }
  if (edges.includes('n')) {
    height = Math.max(MIN_HEIGHT, start.height - dy)
    y = start.y + start.height - height
    if (y < 0) {
      // the top edge stops at the top of the page rather than pushing the window down
      height += y
      y = 0
    }
  }
  return { x, y, width, height }
}
