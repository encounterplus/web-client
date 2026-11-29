import { MeasurementType } from 'src/app/shared/models/measurement';
import { GridType } from 'src/app/shared/models/map';
import { SquareGrid } from './square-grid';
import { HexGrid } from './hex-grid';
import { Hex, Orientation } from './hex';
import { formatDistance, measuredDistance, measurementLabel, measurementLabels } from './measure';

/** A 50 px square grid, 5 ft a cell: 10 px a foot. */
function squareGrid(values: Partial<SquareGrid> = {}): SquareGrid {
    return Object.assign(new SquareGrid(), { size: 50, offsetX: 0, offsetY: 0, scale: 5, units: 'ft' }, values)
}

function hexGrid(orientation: Orientation): HexGrid {
    return Object.assign(new HexGrid(), { size: 50, offsetX: 0, offsetY: 0, scale: 5, units: 'ft', type: GridType.hexFlat, orientation })
}

describe('measuring', () => {

    describe('square cells', () => {

        it('counts every diagonal step as one cell, as the app does', () => {
            const grid = squareGrid()
            expect(grid.cellDistance(25, 25, 175, 75)).toBe(3)
            expect(grid.cellDistance(25, 25, 175, 175)).toBe(3)
            expect(grid.cellDistance(25, 25, 25, 25)).toBe(0)
        })

        it('finds cells from the grid offset', () => {
            const grid = squareGrid({ offsetX: 10 })
            expect(grid.cell(55, 0).x).toBe(0)
            expect(grid.cell(61, 0).x).toBe(1)
        })

        it('clamps cells to 0…1024, with no mirroring of negative positions', () => {
            const grid = squareGrid()
            expect(grid.cell(-100, -1).x).toBe(0)
            expect(grid.cell(-100, -1).y).toBe(0)
            expect(grid.cell(100000, 0).x).toBe(1024)
        })
    })

    describe('hex cells', () => {

        for (const orientation of [Orientation.flat, Orientation.pointy]) {
            it(`counts cube distance between hex centres (${orientation == Orientation.flat ? 'flat' : 'pointy'})`, () => {
                const grid = hexGrid(orientation)
                const a = grid.center(new Hex(0, 0, 0))
                const b = grid.center(new Hex(2, -1, -1))
                const c = grid.center(new Hex(3, 0, -3))
                expect(grid.cellDistance(a.x, a.y, b.x, b.y)).toBe(2)
                expect(grid.cellDistance(a.x, a.y, c.x, c.y)).toBe(3)
            })
        }

        it('rounds a point near a corner into one hex', () => {
            const grid = hexGrid(Orientation.flat)
            const a = grid.center(new Hex(0, 0, 0))
            expect(grid.cellDistance(a.x + 5, a.y + 5, a.x, a.y)).toBe(0)
        })
    })

    describe('distance', () => {

        it('is null for fewer than two points', () => {
            expect(measuredDistance(squareGrid(), MeasurementType.grid, [])).toBeNull()
            expect(measuredDistance(squareGrid(), MeasurementType.grid, [10, 10])).toBeNull()
            expect(measurementLabel(squareGrid(), MeasurementType.grid, [10, 10])).toBe('')
        })

        it('counts a grid measurement in cells, times the scale', () => {
            expect(measuredDistance(squareGrid(), MeasurementType.grid, [25, 25, 175, 75])).toEqual({ distance: 15, cells: 3 })
            expect(measurementLabel(squareGrid(), MeasurementType.grid, [25, 25, 175, 75])).toBe('3 (15 ft)')
        })

        it('nudges each end a pixel inwards, so an end on a grid line counts the cell the line is in', () => {
            // across two cells, grid line to grid line: one step, not the two the raw ends give
            expect(measuredDistance(squareGrid(), MeasurementType.grid, [0, 25, 100, 25])?.cells).toBe(1)
            expect(measuredDistance(squareGrid(), MeasurementType.grid, [25, 25, 100, 25])?.cells).toBe(1)
            // inside one cell: no step
            expect(measuredDistance(squareGrid(), MeasurementType.grid, [0, 25, 50, 25])?.cells).toBe(0)
        })

        it('adds up the cells of every segment', () => {
            expect(measuredDistance(squareGrid(), MeasurementType.grid, [25, 25, 125, 25, 125, 125])?.cells).toBe(4)
        })

        it('measures a precise measurement in pixels over the pixels per unit', () => {
            expect(measuredDistance(squareGrid(), MeasurementType.precise, [0, 0, 30, 40])).toEqual({ distance: 5 })
            expect(measurementLabel(squareGrid(), MeasurementType.precise, [0, 0, 30, 40])).toBe('5 ft')
            expect(measurementLabel(squareGrid(), MeasurementType.precise, [0, 0, 33, 0])).toBe('3.3 ft')
        })

        it('reads a measurement without a type as precise, as the app does', () => {
            expect(measurementLabel(squareGrid(), undefined, [0, 0, 30, 40])).toBe('5 ft')
        })

        it('measures hex grids with their own pixels per unit', () => {
            const grid = hexGrid(Orientation.flat)
            // √3 · 50 px a cell of 5 ft
            const cell = Math.sqrt(3) * 50
            expect(measuredDistance(grid, MeasurementType.precise, [0, 0, cell, 0])?.distance).toBeCloseTo(5, 6)
        })
    })

    it('labels every point after the first with the distance so far, as the app does', () => {
        expect(measurementLabels(squareGrid(), MeasurementType.precise, [0, 0, 0, 100, 60, 180])).toEqual(['10 ft', '20 ft'])
        expect(measurementLabels(squareGrid(), MeasurementType.grid, [25, 25, 125, 25, 125, 125])).toEqual(['2 (10 ft)', '4 (20 ft)'])
        expect(measurementLabels(squareGrid(), MeasurementType.precise, [0, 0])).toEqual([])
    })

    it('formats distances with one decimal at most', () => {
        expect(formatDistance(15)).toBe('15')
        expect(formatDistance(12.25)).toBe('12.3')
        expect(formatDistance(7.04)).toBe('7')
    })
})
