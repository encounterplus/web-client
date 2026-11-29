import * as PIXI from 'pixi.js';
import { GridType } from 'src/app/shared/models/map';
import { SquareGrid } from './square-grid';
import { HexGrid } from './hex-grid';
import { Hex, Orientation } from './hex';
import { snappedPoint } from './snapping';

function squareGrid(values: Partial<SquareGrid> = {}): SquareGrid {
    return Object.assign(new SquareGrid(), { size: 50, offsetX: 0, offsetY: 0, scale: 5, units: 'ft' }, values)
}

function hexGrid(): HexGrid {
    return Object.assign(new HexGrid(), { size: 50, offsetX: 0, offsetY: 0, scale: 5, units: 'ft', type: GridType.hexFlat, orientation: Orientation.flat })
}

describe('snapping', () => {

    it('snaps to the nearest half cell on a square grid — corner, edge or centre — from its offset', () => {
        // a corner
        expect(snappedPoint(squareGrid(), { x: 48, y: 4 }, true)).toEqual(new PIXI.Point(50, 0))
        // a cell's centre
        expect(snappedPoint(squareGrid(), { x: 30, y: 20 }, true)).toEqual(new PIXI.Point(25, 25))
        // the middle of an edge
        expect(snappedPoint(squareGrid(), { x: 37, y: 12 }, true)).toEqual(new PIXI.Point(25, 0))
        expect(snappedPoint(squareGrid({ offsetX: 10, offsetY: 10 }), { x: 37, y: 12 }, true)).toEqual(new PIXI.Point(35, 10))
    })

    it('snaps to the hex centre on a hex grid', () => {
        const grid = hexGrid()
        const centre = grid.center(new Hex(2, -1, -1))
        expect(snappedPoint(grid, { x: centre.x + 7, y: centre.y - 5 }, true)).toEqual(new PIXI.Point(Math.round(centre.x), Math.round(centre.y)))
    })

    it('stays where it was pressed without snapping', () => {
        expect(snappedPoint(squareGrid(), { x: 37.4, y: 12.6 }, false)).toEqual(new PIXI.Point(37, 13))
    })
})
