import * as PIXI from 'pixi.js';
import { WSEventName } from 'src/app/shared/models/wsevent';
import { hitTolerance, Part } from '../models/hit-testing';
import { DrawingTool, MapObjectKind, MapToolHost } from './map-tool';

/** A draft on the tool layer: what is being drawn or dragged, until the app answers. */
export interface Draft<T> {
  update(object: T): void
  destroy(): void
}

/**
 * What a drag does to a placed object: moves the part it pressed (`Part`), or grows it from an end
 * — a new first point (`prepend`) or last point (`append`), as the measure tool does from a
 * measurement's ends.
 */
export type GesturePart = Part | 'prepend' | 'append'

/** A press being dragged: placing a new object (`part` null) or changing a placed one. */
interface Gesture<T> {
  part: GesturePart | null
  /** Where the press was; a snapped point may lie away from it. */
  pressed: PIXI.Point
  /** The object as the gesture started: the placed one, or the new one at the press. */
  original: T
  /** The object as dragged so far. */
  object: T
  draft: Draft<T>
}

/**
 * What the measure and area effect tools share, as in the app. Inside the tool a press always
 * places a new object — over another one too, so effects can overlap — except that a tool may grow
 * its objects from a part (the measure tool from a measurement's ends). Selecting and changing is
 * the move tool's (`beginOnSelected`, `objectAt`, `selectObject`): a tap selects, a drag on the
 * selected object moves the part it lands on, its delete button or the Delete key deletes it.
 * Whatever a drag makes is sent on release — a new object whole, a changed one as the keys that
 * changed — and its draft stays on the map until the app answers; a refusal is shown, and a
 * changed object falls back to what it was.
 */
export abstract class ObjectTool<T extends { id: string }> implements DrawingTool {

  selectedId: string | undefined = undefined
  private gesture?: Gesture<T>
  /** Whether a request was sent and waits for the app's answer: nothing else starts meanwhile. */
  private sending = false

  constructor(protected host: MapToolHost) { }

  abstract readonly kind: MapObjectKind
  /** The object's name in messages: "measurement". */
  protected abstract readonly noun: string
  protected abstract readonly events: { create: WSEventName, update: WSEventName, delete: WSEventName }

  /** The placed objects of this kind on the map shown. */
  protected abstract placed(): T[]
  /** Whether this client may change or delete a placed object (`AppState.mayChange…`). */
  protected abstract mayChange(object: T): boolean
  /** What part of a placed object a press lands on. */
  protected abstract part(object: T, point: PIXI.PointData, tolerance: number): Part | null
  /** Where a selected object's delete button is. */
  protected abstract deleteButton(object: T): { center: PIXI.PointData, radius: number }
  /** A new object, placed at a press. */
  protected abstract created(point: PIXI.PointData, snaps: boolean): T
  /** The object a drag makes of `original`: `part` is what the drag does, `null` for a new one. */
  protected abstract dragged(original: T, part: GesturePart | null, pressed: PIXI.PointData, point: PIXI.PointData, snaps: boolean): T
  /**
   * What a drag from a part of a placed object does inside this tool: `null` — nothing, the press
   * places a new object — unless the tool grows its objects from there. With the move tool, a drag
   * always moves the part.
   */
  protected toolPart(part: Part): GesturePart | null {
    return null
  }

  /** Called once a new object was placed: the area effect tool hands over to the move tool. */
  protected didPlace() { }
  protected abstract copy(object: T): T
  /**
   * A draft showing `object` on the tool layer, with its handles; `editing` for a placed one being
   * dragged, which keeps its selected look.
   */
  protected abstract makeDraft(object: T, editing: boolean): Draft<T>
  /** What a new object is sent as: only what a player may send. */
  protected abstract createData(object: T): any
  /** What a change is sent as: the id and the keys that changed; `null` when nothing did. */
  protected abstract changedData(original: T, edited: T): any | null
  /** Shorter than this, in map pixels, a drag is a tap. */
  protected abstract minimumDrag(): number
  /**
   * Whether a new object is placed on the map when the drag ends: `false` drops it on release,
   * without asking the app, as the measure tool's temporary measurements.
   */
  protected keepsNew(): boolean {
    return true
  }

  /** Whether a new object came out empty, as a measurement whose ends snapped together. */
  protected isEmpty(object: T): boolean {
    return false
  }

  get isDrawing(): boolean {
    return this.gesture != null && !this.sending
  }

  /** The selected object, while it is on the map and this client may still change it. */
  get selected(): T | undefined {
    const object = this.selectedId ? this.placed().find(object => object.id == this.selectedId) : undefined
    return object && this.mayChange(object) ? object : undefined
  }

  begin(point: PIXI.PointData, snaps: boolean) {
    if (this.sending) {
      return
    }
    this.cancel()
    const pressed = new PIXI.Point(point.x, point.y)

    const hit = this.hit(point)
    const grows = hit ? this.toolPart(hit.part) : null
    if (hit && grows) {
      this.startChange(hit.object, grows, pressed)
      return
    }

    this.select(undefined)
    const object = this.created(point, snaps)
    this.gesture = { part: null, pressed, original: object, object, draft: this.makeDraft(object, false) }
  }

  // MARK: The move tool

  /**
   * A press with the move tool: it changes only the selected object — dragging it by what the
   * press lands on, or deleting it by its delete button — and never selects another or places
   * one, so a drag elsewhere still pans the map. Selecting is a tap (`selectAt`).
   *
   * @returns Whether the press was taken, so the map doesn't pan.
   */
  beginOnSelected(point: PIXI.PointData): boolean {
    const selected = this.selected
    if (this.sending || !selected) {
      return false
    }
    this.cancel()
    const button = this.deleteButton(selected)
    if (Math.hypot(point.x - button.center.x, point.y - button.center.y) <= button.radius) {
      this.deleteSelected()
      return true
    }
    const part = this.part(selected, point, hitTolerance(this.host.zoom))
    if (!part) {
      return false
    }
    this.startChange(selected, part, new PIXI.Point(point.x, point.y))
    return true
  }

  /** The object a tap at a point selects: the topmost one this client may change; `null` when none. */
  objectAt(point: PIXI.PointData): T | null {
    return this.hit(point)?.object ?? null
  }

  /**
   * Selects an object by id, or nothing — nothing, too, for one this client may not change; a
   * draft being drawn is dropped.
   */
  selectObject(id: string | undefined) {
    this.cancel()
    if (this.sending) {
      return
    }
    const object = id ? this.placed().find(object => object.id == id) : undefined
    this.select(object && this.mayChange(object) ? object.id : undefined)
  }

  move(point: PIXI.PointData, snaps: boolean) {
    const gesture = this.gesture
    if (!this.isDrawing || !gesture) {
      return
    }
    gesture.object = this.dragged(gesture.original, gesture.part, gesture.pressed, point, snaps)
    gesture.draft.update(gesture.object)
  }

  /**
   * Ends the drag and sends what it made. A tap places nothing — on a placed object it only
   * selects it — and a change that changed nothing isn't sent.
   */
  async end(point: PIXI.PointData, snaps: boolean) {
    const gesture = this.gesture
    if (!this.isDrawing || !gesture) {
      return
    }
    const tapped = Math.hypot(point.x - gesture.pressed.x, point.y - gesture.pressed.y) < this.minimumDrag()
    if (!tapped) {
      this.move(point, snaps)
    }
    const creating = gesture.part == null
    const data = tapped || (creating && !this.keepsNew()) ? null
      : creating ? (this.isEmpty(gesture.object) ? null : this.createData(gesture.object))
      : this.changedData(gesture.original, gesture.object)
    if (data == null) {
      this.finishGesture()
      return
    }

    this.sending = true
    let placed = false
    try {
      await this.host.change(creating ? this.events.create : this.events.update, data)
      if (creating) {
        // the answer is in the map's state; the broadcast that draws it may come later
        await this.host.redrawPlaced(this.kind)
        placed = true
      }
    } catch (error) {
      this.host.showError(`The ${this.noun} wasn't ${creating ? 'placed' : 'changed'}: ${(error as Error).message}`)
    } finally {
      this.sending = false
      this.finishGesture()
    }
    if (placed) {
      this.didPlace()
    }
  }

  cancel() {
    if (this.sending || !this.gesture) {
      return
    }
    this.finishGesture()
  }

  deselect() {
    this.cancel()
    if (!this.sending) {
      this.select(undefined)
    }
  }

  async deleteSelected() {
    const selected = this.selected
    if (!selected || this.sending) {
      return
    }
    this.cancel()
    this.sending = true
    try {
      await this.host.change(this.events.delete, { id: selected.id })
      // gone at once, rather than when the app's broadcast arrives
      this.removePlaced(selected.id)
      this.selectedId = undefined
      await this.host.redrawPlaced(this.kind)
    } catch (error) {
      this.host.showError(`The ${this.noun} wasn't deleted: ${(error as Error).message}`)
    } finally {
      this.sending = false
      this.host.showPlaced(this.kind, this.selectedId, undefined)
    }
  }

  /** Takes a deleted object out of the map's state. */
  protected abstract removePlaced(id: string): void

  /** The object a press lands on, the selected one first, then the topmost this client may change. */
  private hit(point: PIXI.PointData): { object: T, part: Part } | null {
    const tolerance = hitTolerance(this.host.zoom)
    const selected = this.selected
    const selectedPart = selected ? this.part(selected, point, tolerance) : null
    if (selected && selectedPart) {
      return { object: selected, part: selectedPart }
    }
    const placed = this.placed()
    for (let i = placed.length - 1; i >= 0; i--) {
      const object = placed[i]
      if (!this.mayChange(object)) {
        continue
      }
      const part = this.part(object, point, tolerance)
      if (part) {
        return { object, part }
      }
    }
    return null
  }

  /**
   * Starts dragging a placed object, hidden behind a draft. Moving a part selects it; growing it
   * from an end doesn't, as drawing a new one doesn't.
   */
  private startChange(object: T, part: GesturePart, pressed: PIXI.Point) {
    const original = this.copy(object)
    const grows = part == 'prepend' || part == 'append'
    this.select(grows ? undefined : original.id, original.id)
    this.gesture = { part, pressed, original, object: original, draft: this.makeDraft(this.copy(original), true) }
  }

  private select(id: string | undefined, editingId?: string) {
    this.selectedId = id
    this.host.showPlaced(this.kind, id, editingId)
  }

  /** Drops the draft and shows the placed object again, which the app's answer has redrawn. */
  private finishGesture() {
    this.gesture?.draft.destroy()
    this.gesture = undefined
    this.host.showPlaced(this.kind, this.selectedId, undefined)
  }
}
