import * as PIXI from 'pixi.js';
import { Grid } from './grid';
import { HexGrid } from './hex-grid';

/**
 * Where a point lands with snapping, as the app snaps it: on a square grid the nearest half-cell
 * point — a corner, the middle of an edge, or a cell's centre — and on a hex grid the nearest hex
 * centre. Without snapping, the point itself, rounded to whole pixels as the app stores points.
 * Used for an area effect's point of origin and for both ends of a measurement.
 */
export function snappedPoint(grid: Grid, point: PIXI.PointData, snaps: boolean): PIXI.Point {
    if (!snaps) {
        return new PIXI.Point(Math.round(point.x), Math.round(point.y))
    }
    if (grid instanceof HexGrid) {
        const centre = grid.center(grid.hex(new PIXI.Point(point.x, point.y)).round())
        return new PIXI.Point(Math.round(centre.x), Math.round(centre.y))
    }
    const half = grid.size / 2
    const snap = (value: number, offset: number) => Math.round(offset + Math.round((value - offset) / half) * half)
    return new PIXI.Point(snap(point.x, grid.offsetX), snap(point.y, grid.offsetY))
}
