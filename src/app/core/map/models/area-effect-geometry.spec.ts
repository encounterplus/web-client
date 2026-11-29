import * as PIXI from 'pixi.js';
import { AreaEffectShape } from 'src/app/shared/models/area-effect';
import { GridType } from 'src/app/shared/models/map';
import { SquareGrid } from './square-grid';
import { HexGrid } from './hex-grid';
import { Orientation } from './hex';
import { areaEffectGeometry, areaEffectLabel, cellLength } from './area-effect-geometry';

/** A 50 px square grid, 5 ft a cell: 10 px a foot. */
function squareGrid(values: Partial<SquareGrid> = {}): SquareGrid {
    return Object.assign(new SquareGrid(), { size: 50, offsetX: 0, offsetY: 0, scale: 5, units: 'ft' }, values)
}

function hexGrid(): HexGrid {
    return Object.assign(new HexGrid(), { size: 50, offsetX: 0, offsetY: 0, scale: 5, units: 'ft', type: GridType.hexFlat, orientation: Orientation.flat })
}

const origin = new PIXI.Point(0, 0)

describe('area effect geometry', () => {

    it('takes a cell as the grid scale in pixels', () => {
        expect(cellLength(squareGrid())).toBe(50)
        expect(cellLength(hexGrid())).toBeCloseTo(Math.sqrt(3) * 50, 6)
    })

    describe('size and direction', () => {

        it('reads the drag as the app does: the angle towards the end, its distance as length and radius', () => {
            const geometry = areaEffectGeometry(squareGrid(), AreaEffectShape.cone, origin, { x: 30, y: 40 }, false)
            expect(geometry.length).toBe(50)
            expect(geometry.radius).toBe(50)
            expect(geometry.angle).toBeCloseTo(Math.atan2(40, 30), 10)
            expect(geometry.width).toBe(0)
        })

        it('snaps the distance to whole cells on a square grid, one at least', () => {
            expect(areaEffectGeometry(squareGrid(), AreaEffectShape.sphere, origin, { x: 120, y: 10 }, true).radius).toBe(100)
            expect(areaEffectGeometry(squareGrid(), AreaEffectShape.sphere, origin, { x: 10, y: 0 }, true).radius).toBe(50)
        })

        it('keeps the drag angle for a cone or line, and turns a cube or square in quarter turns', () => {
            const end = { x: 100, y: 30 }
            expect(areaEffectGeometry(squareGrid(), AreaEffectShape.cone, origin, end, true).angle).toBeCloseTo(Math.atan2(30, 100), 10)
            expect(areaEffectGeometry(squareGrid(), AreaEffectShape.cube, origin, end, true).angle).toBe(0)
            expect(areaEffectGeometry(squareGrid(), AreaEffectShape.square, origin, { x: 10, y: 100 }, true).angle).toBeCloseTo(Math.PI / 2, 10)
            expect(Math.abs(areaEffectGeometry(squareGrid(), AreaEffectShape.cube, origin, { x: -100, y: 1 }, true).angle)).toBeCloseTo(Math.PI, 10)
        })

        it('gives a line one cell of width', () => {
            expect(areaEffectGeometry(squareGrid(), AreaEffectShape.line, origin, { x: 300, y: 0 }, true).width).toBe(50)
            expect(areaEffectGeometry(hexGrid(), AreaEffectShape.line, origin, { x: 300, y: 0 }, true).width).toBeCloseTo(Math.sqrt(3) * 50, 6)
        })

        it('keeps the distance as dragged on a hex grid, or without snapping', () => {
            expect(areaEffectGeometry(hexGrid(), AreaEffectShape.sphere, origin, { x: 120, y: 0 }, true).radius).toBe(120)
            expect(areaEffectGeometry(squareGrid(), AreaEffectShape.sphere, origin, { x: 120, y: 0 }, false).radius).toBe(120)
        })
    })

    it('labels the size the shape reads as', () => {
        const grid = squareGrid()
        const geometry = areaEffectGeometry(grid, AreaEffectShape.sphere, origin, { x: 100, y: 0 }, false)
        expect(areaEffectLabel(grid, AreaEffectShape.sphere, geometry)).toBe('10 ft')
        expect(areaEffectLabel(grid, AreaEffectShape.cone, geometry)).toBe('10 ft')
        // a square reaches its length each way
        expect(areaEffectLabel(grid, AreaEffectShape.square, geometry)).toBe('20 ft')
    })
})
