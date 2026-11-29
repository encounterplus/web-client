import * as PIXI from 'pixi.js';
import { v4 as uuidv4 } from 'uuid';
import { AreaEffect } from 'src/app/shared/models/area-effect';
import { ToolOptions } from 'src/app/shared/models/tool-options';
import { WSEventName } from 'src/app/shared/models/wsevent';
import { Utils } from 'src/app/shared/utils';
import { areaEffectGeometry, cellLength } from '../models/area-effect-geometry';
import { Grid } from '../models/grid';
import { areaEffectDeleteButton, areaEffectPart, deleteButtonRadius, Part } from '../models/hit-testing';
import { snappedPoint } from '../models/snapping';
import { AreaEffectView } from '../views/area-effect-view';
import { MapObjectKind } from './map-tool';
import { Draft, ObjectTool } from './object-tool';
import { Tool } from '../../toolbar/toolbar.component';

/** The keys a drag can change, compared to send only the ones that did. */
const geometryKeys = ['x', 'y', 'angle', 'length', 'radius'] as const

/**
 * Places area effects in the shape last chosen (`ToolOptions.areaEffectShape`) — press at the
 * point of origin, drag to the size and direction, shown as it changes — over others too, so they
 * can overlap. Once one is placed the move tool takes over, as in the app, where a drag on the
 * selected effect moves it by its point of origin or shape, and resizes and turns it by its far
 * end. Leaves `source` and `reference` alone: picking them needs pickers the client lacks.
 */
export class AreaEffectTool extends ObjectTool<AreaEffect> {

  readonly kind: MapObjectKind = 'areaEffect'
  protected readonly noun = 'area effect'
  protected readonly events = { create: WSEventName.createAreaEffect, update: WSEventName.updateAreaEffect, delete: WSEventName.deleteAreaEffect }

  protected placed(): AreaEffect[] {
    return this.host.state.map?.areaEffects ?? []
  }

  protected mayChange(effect: AreaEffect): boolean {
    return this.host.state.mayChangeAreaEffect(effect)
  }

  protected part(effect: AreaEffect, point: PIXI.PointData, tolerance: number): Part | null {
    return areaEffectPart(effect, point, tolerance)
  }

  protected deleteButton(effect: AreaEffect) {
    return { center: areaEffectDeleteButton(effect, this.host.zoom), radius: deleteButtonRadius(this.host.zoom) }
  }

  protected created(point: PIXI.PointData, snaps: boolean): AreaEffect {
    const grid = this.host.grid
    const origin = snappedPoint(grid, point, snaps)
    const shape = ToolOptions.areaEffectShape
    return {
      id: uuidv4(),
      shape,
      color: Utils.userColor(),
      zIndex: 0,
      opacity: 1,
      hidden: false,
      ...areaEffectGeometry(grid, shape, origin, origin, false),
    }
  }

  protected dragged(original: AreaEffect, part: Part | null, pressed: PIXI.PointData, point: PIXI.PointData, snaps: boolean): AreaEffect {
    const grid = this.host.grid
    const effect = this.copy(original)
    switch (part) {
      case null:
        return { ...effect, ...areaEffectGeometry(grid, effect.shape, effect, point, snaps) }
      case 'end':
        // resized and turned around its point of origin; a line keeps its width
        return { ...effect, ...areaEffectGeometry(grid, effect.shape, effect, point, snaps), width: original.width }
      case 'start': {
        const origin = snappedPoint(grid, point, snaps)
        return { ...effect, x: origin.x, y: origin.y }
      }
      case 'body': {
        const origin = snappedPoint(grid, { x: original.x + point.x - pressed.x, y: original.y + point.y - pressed.y }, snaps)
        return { ...effect, x: origin.x, y: origin.y }
      }
      default:
        // an area effect has no points between its ends
        return effect
    }
  }

  protected copy(effect: AreaEffect): AreaEffect {
    return { ...effect }
  }

  protected makeDraft(effect: AreaEffect, editing: boolean): Draft<AreaEffect> {
    // the view shows the handles and the size while it is a draft
    const view = new AreaEffectView(effect, this.host.grid)
    view.selected = editing
    view.draft = true
    view.zoom = this.host.zoom
    this.host.toolLayer.addChild(view)
    view.draw()
    return {
      update: (effect) => {
        view.areaEffect = effect
        view.draw()
      },
      destroy: () => {
        view.dispose()
        view.destroy({ children: true })
      },
    }
  }

  protected createData(effect: AreaEffect) {
    // only what a player may send: the app refuses anything else
    const { id, shape, color, x, y, angle, length, radius, width } = effect
    const data: Partial<AreaEffect> = { id, shape, color, x, y, angle, length, radius }
    if (width > 0) {
      data.width = width
    }
    return data
  }

  protected changedData(original: AreaEffect, edited: AreaEffect) {
    const changed: Partial<AreaEffect> = {}
    for (const key of geometryKeys) {
      if (original[key] != edited[key]) {
        changed[key] = edited[key]
      }
    }
    return Object.keys(changed).length == 0 ? null : { id: edited.id, ...changed }
  }

  protected minimumDrag(): number {
    return AreaEffectTool.minimumLength(this.host.grid)
  }

  /** The move tool takes over, as in the app, so the next press adjusts rather than places again. */
  protected didPlace() {
    this.host.requestTool?.(Tool.move)
  }

  protected removePlaced(id: string) {
    const map = this.host.state.map
    if (map) {
      map.areaEffects = map.areaEffects.filter(effect => effect.id != id)
    }
  }

  /** Shorter than this, in map pixels, a drag is a tap: a fifth of a cell. */
  static minimumLength(grid: Grid): number {
    return Math.max(4, cellLength(grid) / 5)
  }
}
