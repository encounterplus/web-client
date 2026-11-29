import * as PIXI from 'pixi.js';
import { WSEventName } from 'src/app/shared/models/wsevent';
import { Grid } from '../models/grid';

/** What a drawing tool needs from the map it draws on: `MapContainer`. */
export interface MapToolHost {
  /** Where the draft is shown, above everything placed. */
  readonly toolLayer: PIXI.Container
  readonly grid: Grid
  /** Sends a request, answering the changed object, or throwing a `RequestError` (`DataService.change`). */
  change(name: WSEventName, data: any): Promise<any>
  /** Draws the placed measurements again, once a new one is in the map's state. */
  redrawMeasurements(): Promise<void>
  /** Draws the placed area effects again, once a new one is in the map's state. */
  redrawAreaEffects(): Promise<void>
  /** Tells the user something wasn't placed, and why. */
  showError(message: string): void
}

/**
 * A tool that places something by dragging on the map: press, drag, release. `snaps` is whether
 * the gesture snaps to the grid: the toolbar's switch (`ToolOptions.snaps`), flipped while Alt is held.
 */
export interface DrawingTool {
  /** Whether a draft is being drawn, so pointer moves and releases belong to the tool. */
  readonly isDrawing: boolean
  begin(point: PIXI.PointData, snaps: boolean): void
  move(point: PIXI.PointData, snaps: boolean): void
  end(point: PIXI.PointData, snaps: boolean): Promise<void>
  /** Drops the draft being drawn, without sending it; one already sent stays until answered. */
  cancel(): void
}
