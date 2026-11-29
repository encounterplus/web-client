import * as PIXI from 'pixi.js';
import { v4 as uuidv4 } from 'uuid';
import { Measurement } from 'src/app/shared/models/measurement';
import { ToolOptions } from 'src/app/shared/models/tool-options';
import { WSEventName } from 'src/app/shared/models/wsevent';
import { Utils } from 'src/app/shared/utils';
import { Grid } from '../models/grid';
import { DrawingTool, MapToolHost } from './map-tool';
import { snappedPoint } from '../models/snapping';
import { MeasurementView } from '../views/measurement-view';

/**
 * Draws one measurement by dragging — press at the start, release at the end, both snapped to the
 * grid unless snapping is off — and asks the app to place it. The draft stays on the map until the app answers: then the placed one is drawn and
 * the draft dropped, or a refusal is shown and the draft dropped. One segment; waypoints may come
 * later.
 */
export class MeasureTool implements DrawingTool {

  /** The measurement being drawn or sent; `undefined` between gestures. */
  private draft?: MeasurementView
  /** Whether the draft has been sent and waits for the app's answer. */
  private sending = false
  /** Where the press was; the start may have snapped away from it. */
  private pressed?: PIXI.Point

  constructor(private host: MapToolHost) { }

  /** Whether a measurement is being drawn, so pointer moves and releases belong to the tool. */
  get isDrawing(): boolean {
    return this.draft != null && !this.sending
  }

  /** Starts a measurement at a point on the map; ignored while the last one waits for its answer. */
  begin(point: PIXI.PointData, snaps: boolean) {
    if (this.sending) {
      return
    }
    this.cancel()
    this.pressed = new PIXI.Point(point.x, point.y)
    const { x, y } = snappedPoint(this.host.grid, point, snaps)
    const measurement: Measurement = {
      id: uuidv4(),
      type: ToolOptions.measurementType,
      color: Utils.userColor(),
      hidden: false,
      data: [x, y, x, y],
    }
    this.draft = new MeasurementView(measurement, this.host.grid)
    this.host.toolLayer.addChild(this.draft)
    this.draft.draw()
  }

  /** Moves the end of the measurement being drawn. */
  move(point: PIXI.PointData, snaps: boolean) {
    if (!this.isDrawing || !this.draft) {
      return
    }
    const end = snappedPoint(this.host.grid, point, snaps)
    const data = this.draft.measurement.data
    data[2] = end.x
    data[3] = end.y
    this.draft.draw()
  }

  /**
   * Ends the measurement at a point and sends it. A drag too short to mean anything — a tap, or
   * one whose ends snapped onto the same point — is dropped without asking.
   */
  async end(point: PIXI.PointData, snaps: boolean) {
    if (!this.isDrawing || !this.draft) {
      return
    }
    this.move(point, snaps)
    const draft = this.draft
    const [ax, ay, bx, by] = draft.measurement.data
    const dragged = this.pressed ? Math.hypot(point.x - this.pressed.x, point.y - this.pressed.y) : 0
    if (dragged < MeasureTool.minimumLength(this.host.grid) || (ax == bx && ay == by)) {
      this.cancel()
      return
    }

    // only what a player may send: the app refuses anything else
    const { id, type, color, data } = draft.measurement
    this.sending = true
    try {
      await this.host.change(WSEventName.createMeasurement, { id, type, color, data })
      await this.host.redrawMeasurements()
    } catch (error) {
      this.host.showError(`The measurement wasn't placed: ${(error as Error).message}`)
    } finally {
      this.sending = false
      if (this.draft === draft) {
        this.cancel()
      }
    }
  }

  /** Drops the measurement being drawn, without sending it. One already sent stays until answered. */
  cancel() {
    if (this.sending || !this.draft) {
      return
    }
    this.draft.destroy({ children: true })
    this.draft = undefined
  }

  /** Shorter than this, in map pixels, a drag is a tap: a fifth of a cell. */
  static minimumLength(grid: Grid): number {
    return Math.max(4, grid.size / 5)
  }
}
