import * as PIXI from 'pixi.js';
import { AppState } from 'src/app/shared/models/app-state';
import { WSEventName } from 'src/app/shared/models/wsevent';
import { Grid } from '../models/grid';
import type { Tool } from '../../toolbar/toolbar.component';

/** The kinds of object players place on the map. */
export type MapObjectKind = 'measurement' | 'areaEffect'

/** What a drawing tool needs from the map it draws on: `MapContainer`. */
export interface MapToolHost {
  /** Where drafts are shown, above everything placed. */
  readonly toolLayer: PIXI.Container
  readonly grid: Grid
  /** Screen pixels per map pixel: handles and what a press may hit keep one size on screen. */
  readonly zoom: number
  /** Who this client is and what is on the map, for what it may change. */
  readonly state: AppState
  /** Sends a request, answering the changed object, or throwing a `RequestError` (`DataService.change`). */
  change(name: WSEventName, data: any): Promise<any>
  /** Draws the placed objects of a kind again, from the map's state. */
  redrawPlaced(kind: MapObjectKind): Promise<void>
  /**
   * Shows which placed object of a kind is selected, and hides the one being edited, whose draft
   * stands in for it; both kept across redraws until changed.
   */
  showPlaced(kind: MapObjectKind, selectedId: string | undefined, editingId: string | undefined): void
  /** Tells the user something didn't happen, and why. */
  showError(message: string): void
  /** Asks for another tool, as the toolbar would pick it: the area effect tool hands over to moving. */
  requestTool?(tool: Tool): void
}

/**
 * A tool that places things by dragging on the map — press, drag, release — and changes the ones
 * this client may change: a press on one selects it and drags it, a press elsewhere places a new
 * one. `snaps` is whether the gesture snaps to the grid: the toolbar's switch
 * (`ToolOptions.snaps`), flipped while Alt is held.
 */
export interface DrawingTool {
  /** Whether a draft is being drawn, so pointer moves and releases belong to the tool. */
  readonly isDrawing: boolean
  /** The selected object's id; `undefined` with nothing selected. */
  readonly selectedId: string | undefined
  begin(point: PIXI.PointData, snaps: boolean): void
  move(point: PIXI.PointData, snaps: boolean): void
  end(point: PIXI.PointData, snaps: boolean): Promise<void>
  /** Drops the draft being drawn, without sending it; one already sent stays until answered. */
  cancel(): void
  /** Drops the draft and the selection. */
  deselect(): void
  /** Asks the app to delete the selected object. */
  deleteSelected(): Promise<void>
}
