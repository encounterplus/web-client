import * as PIXI from 'pixi.js';
import { v4 as uuidv4 } from 'uuid';
import { Measurement } from 'src/app/shared/models/measurement';
import { ToolOptions } from 'src/app/shared/models/tool-options';
import { WSEventName } from 'src/app/shared/models/wsevent';
import { Grid } from '../models/grid';
import { deleteButtonRadius, measurementDeleteButton, measurementPart, Part } from '../models/hit-testing';
import { snappedPoint } from '../models/snapping';
import { MeasurementView } from '../views/measurement-view';
import { MapObjectKind } from './map-tool';
import { Draft, GesturePart, ObjectTool } from './object-tool';

/**
 * Draws measurements by dragging — press at the start, release at the end, both snapped to the
 * grid unless snapping is off — and grows the ones this client drew: a drag from the first or last
 * point adds a point there, so a measurement gets as many as it needs. The tool stays up after a
 * measurement, as in the app. Changing one is the move tool's: a drag on a point moves that point,
 * a drag on the line moves the whole measurement. With *Keep on Map* off (`ToolOptions.keepsMeasurements`)
 * a measurement is temporary, as the app's ruler: it shows while dragging and is gone on release,
 * never sent.
 */
export class MeasureTool extends ObjectTool<Measurement> {

  readonly kind: MapObjectKind = 'measurement'
  protected readonly noun = 'measurement'
  protected readonly events = { create: WSEventName.createMeasurement, update: WSEventName.updateMeasurement, delete: WSEventName.deleteMeasurement }

  protected placed(): Measurement[] {
    return this.host.state.map?.measurements ?? []
  }

  protected mayChange(measurement: Measurement): boolean {
    return this.host.state.mayChangeMeasurement(measurement)
  }

  protected part(measurement: Measurement, point: PIXI.PointData, tolerance: number): Part | null {
    return measurementPart(measurement, point, tolerance)
  }

  protected deleteButton(measurement: Measurement) {
    return { center: measurementDeleteButton(measurement, this.host.zoom), radius: deleteButtonRadius(this.host.zoom) }
  }

  protected created(point: PIXI.PointData, snaps: boolean): Measurement {
    const { x, y } = snappedPoint(this.host.grid, point, snaps)
    return {
      id: uuidv4(),
      type: ToolOptions.measurementType,
      color: this.host.state.userColor,
      hidden: false,
      data: [x, y, x, y],
    }
  }

  /**
   * Inside the tool, a drag from either end draws on from there; anywhere else draws a new one.
   * Temporary measurements never grow a kept one: every drag draws a new one.
   */
  protected toolPart(part: Part): GesturePart | null {
    if (!ToolOptions.keepsMeasurements) {
      return null
    }
    return part == 'start' ? 'prepend' : part == 'end' ? 'append' : null
  }

  /** Unless the user keeps measurements, one is temporary: drawn while dragging, gone on release. */
  protected keepsNew(): boolean {
    return ToolOptions.keepsMeasurements
  }

  protected dragged(original: Measurement, part: GesturePart | null, pressed: PIXI.PointData, point: PIXI.PointData, snaps: boolean): Measurement {
    const measurement = this.copy(original)
    const data = measurement.data
    const n = data.length
    const grid = this.host.grid
    if (typeof part == 'number') {
      // a point between the ends moves on its own
      const moved = snappedPoint(grid, point, snaps)
      data[2 * part] = moved.x
      data[2 * part + 1] = moved.y
      return measurement
    }
    switch (part) {
      case 'append': {
        // a point on the last one adds nothing
        const end = snappedPoint(grid, point, snaps)
        if (end.x != data[n - 2] || end.y != data[n - 1]) {
          data.push(end.x, end.y)
        }
        break
      }
      case 'prepend': {
        const start = snappedPoint(grid, point, snaps)
        if (start.x != data[0] || start.y != data[1]) {
          data.unshift(start.x, start.y)
        }
        break
      }
      case null:
      case 'end': {
        const end = snappedPoint(grid, point, snaps)
        data[n - 2] = end.x
        data[n - 1] = end.y
        break
      }
      case 'start': {
        const start = snappedPoint(grid, point, snaps)
        data[0] = start.x
        data[1] = start.y
        break
      }
      case 'body': {
        // the start snaps, and every point follows it
        const start = snappedPoint(grid, { x: data[0] + point.x - pressed.x, y: data[1] + point.y - pressed.y }, snaps)
        const dx = start.x - data[0]
        const dy = start.y - data[1]
        for (let i = 0; i + 1 < n; i += 2) {
          data[i] += dx
          data[i + 1] += dy
        }
        break
      }
    }
    return measurement
  }

  protected copy(measurement: Measurement): Measurement {
    return { ...measurement, data: [...measurement.data] }
  }

  protected makeDraft(measurement: Measurement, editing: boolean): Draft<Measurement> {
    const view = new MeasurementView(measurement, this.host.grid)
    view.selected = editing
    view.draft = true
    view.zoom = this.host.zoom
    this.host.toolLayer.addChild(view)
    view.draw()
    return {
      update: (measurement) => {
        view.measurement = measurement
        view.draw()
      },
      destroy: () => view.destroy({ children: true }),
    }
  }

  protected createData(measurement: Measurement) {
    // only what a player may send: the app refuses anything else
    const { id, type, color, data } = measurement
    return { id, type, color, data }
  }

  protected changedData(original: Measurement, edited: Measurement) {
    const same = original.data.length == edited.data.length && original.data.every((value, i) => value == edited.data[i])
    return same ? null : { id: edited.id, data: edited.data }
  }

  protected minimumDrag(): number {
    return MeasureTool.minimumLength(this.host.grid)
  }

  protected isEmpty(measurement: Measurement): boolean {
    const [ax, ay, bx, by] = measurement.data
    return ax == bx && ay == by
  }

  protected removePlaced(id: string) {
    const map = this.host.state.map
    if (map) {
      map.measurements = map.measurements.filter(measurement => measurement.id != id)
    }
  }

  /** Shorter than this, in map pixels, a drag is a tap: a fifth of a cell. */
  static minimumLength(grid: Grid): number {
    return Math.max(4, grid.size / 5)
  }
}
