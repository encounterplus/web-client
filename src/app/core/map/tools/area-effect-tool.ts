import * as PIXI from 'pixi.js';
import { v4 as uuidv4 } from 'uuid';
import { AreaEffect } from 'src/app/shared/models/area-effect';
import { ToolOptions } from 'src/app/shared/models/tool-options';
import { WSEventName } from 'src/app/shared/models/wsevent';
import { Utils } from 'src/app/shared/utils';
import { areaEffectGeometry, areaEffectLabel, cellLength } from '../models/area-effect-geometry';
import { snappedPoint } from '../models/snapping';
import { AreaEffectView } from '../views/area-effect-view';
import { DrawingTool, MapToolHost } from './map-tool';

/** A draft area effect: the effect, its view, and its size label. */
interface Draft {
  effect: AreaEffect
  /** Where the press was; the point of origin may have snapped away from it. */
  pressed: PIXI.Point
  origin: PIXI.Point
  container: PIXI.Container
  view: AreaEffectView
  label: PIXI.Text
}

/**
 * Places one area effect by dragging, in the shape last chosen (`ToolOptions.areaEffectShape`):
 * press at its point of origin — snapped to the grid — and drag to its size and direction, with
 * the size shown as it changes. As with measurements, the draft stays until the app answers.
 * Leaves `source` and `reference` unset: what an effect comes from is picked when editing it.
 */
export class AreaEffectTool implements DrawingTool {

  private draft?: Draft
  private sending = false

  constructor(private host: MapToolHost) { }

  get isDrawing(): boolean {
    return this.draft != null && !this.sending
  }

  begin(point: PIXI.PointData, snaps: boolean) {
    if (this.sending) {
      return
    }
    this.cancel()
    const grid = this.host.grid
    const origin = snappedPoint(grid, point, snaps)
    const effect: AreaEffect = {
      id: uuidv4(),
      shape: ToolOptions.areaEffectShape,
      color: Utils.userColor(),
      zIndex: 0,
      opacity: 1,
      hidden: false,
      ...areaEffectGeometry(grid, ToolOptions.areaEffectShape, origin, origin, false),
    }
    const container = new PIXI.Container()
    const view = new AreaEffectView(effect, grid)
    const label = new PIXI.Text({ text: "", style: { fontFamily: 'Arial', fontSize: 24, fontWeight: 'bold', fill: 0xffffff, align: 'center', stroke: { color: 0x000000, width: 4 } } })
    label.anchor.set(0.5, 0.5)
    label.resolution = 2
    container.addChild(view)
    container.addChild(label)
    this.host.toolLayer.addChild(container)
    this.draft = { effect, pressed: new PIXI.Point(point.x, point.y), origin, container, view, label }
    this.redraw()
  }

  move(point: PIXI.PointData, snaps: boolean) {
    const draft = this.draft
    if (!this.isDrawing || !draft) {
      return
    }
    Object.assign(draft.effect, areaEffectGeometry(this.host.grid, draft.effect.shape, draft.origin, point, snaps))
    this.redraw()
  }

  /**
   * Ends the drag and sends the effect. A drag too short to mean anything — a tap — is dropped
   * without asking, even though snapping would have made it a cell wide.
   */
  async end(point: PIXI.PointData, snaps: boolean) {
    const draft = this.draft
    if (!this.isDrawing || !draft) {
      return
    }
    if (Math.hypot(point.x - draft.pressed.x, point.y - draft.pressed.y) < AreaEffectTool.minimumLength(this.host)) {
      this.cancel()
      return
    }
    this.move(point, snaps)

    // only what a player may send: the app refuses anything else
    const { id, shape, color, x, y, angle, length, radius, width } = draft.effect
    const data: Partial<AreaEffect> = { id, shape, color, x, y, angle, length, radius }
    if (width > 0) {
      data.width = width
    }
    this.sending = true
    try {
      await this.host.change(WSEventName.createAreaEffect, data)
      await this.host.redrawAreaEffects()
    } catch (error) {
      this.host.showError(`The area effect wasn't placed: ${(error as Error).message}`)
    } finally {
      this.sending = false
      this.cancel()
    }
  }

  cancel() {
    if (this.sending || !this.draft) {
      return
    }
    this.draft.view.dispose()
    this.draft.container.destroy({ children: true })
    this.draft = undefined
  }

  /** Shorter than this, in map pixels, a drag is a tap: a fifth of a cell. */
  static minimumLength(host: MapToolHost): number {
    return Math.max(4, cellLength(host.grid) / 5)
  }

  /** Draws the draft and puts its size beside the end being dragged. */
  private redraw() {
    const draft = this.draft
    if (!draft) {
      return
    }
    const grid = this.host.grid
    const effect = draft.effect
    draft.view.draw()

    const text = effect.length > 0 ? areaEffectLabel(grid, effect.shape, effect) : ""
    draft.label.visible = text != ""
    draft.label.text = text
    const fontSize = Math.max(12, Math.round(grid.size * 0.36))
    draft.label.style.fontSize = fontSize
    draft.label.style.stroke = { color: 0x000000, width: Math.max(2, Math.round(fontSize / 6)) }
    const offset = grid.size * 0.6 + Math.max(draft.label.width, draft.label.height) / 2
    draft.label.position.set(
      effect.x + Math.cos(effect.angle) * (effect.length + offset),
      effect.y + Math.sin(effect.angle) * (effect.length + offset),
    )
  }
}
