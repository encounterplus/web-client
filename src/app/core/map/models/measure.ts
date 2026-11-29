import { MeasurementType } from 'src/app/shared/models/measurement';
import { Grid } from './grid';

/**
 * How long a measurement is, counted as the app counts it (`MeasurementView.updateText` there),
 * so a player's label and the GM's agree.
 *
 * - `grid`: cells crossed, segment by segment — each end nudged one pixel towards the other, so an
 *   end lying on a grid line counts the cell the segment is in — times the grid's scale.
 * - `precise`: the length in pixels, over the grid's pixels per unit.
 *
 * @param data The points, as a flat list of x and y, as a measurement stores them.
 * @returns The distance in the grid's units, and for a grid measurement the cells; `null` for
 *   fewer than two points.
 */
export function measuredDistance(grid: Grid, type: MeasurementType | undefined, data: number[]): { distance: number, cells?: number } | null {
    if (data.length < 4) {
        return null
    }
    if (type == MeasurementType.grid) {
        let cells = 0
        for (let i = 0; i + 3 < data.length; i += 2) {
            cells += nudgedCellDistance(grid, data[i], data[i + 1], data[i + 2], data[i + 3])
        }
        return { distance: cells * grid.scale, cells }
    }
    let pixels = 0
    for (let i = 0; i + 3 < data.length; i += 2) {
        pixels += Math.hypot(data[i + 2] - data[i], data[i + 3] - data[i + 1])
    }
    return { distance: pixels / grid.pixelRatio }
}

/**
 * The label the app shows: `3 (15 ft)` for a grid measurement, `12.5 ft` for a precise one; empty
 * for fewer than two points.
 */
export function measurementLabel(grid: Grid, type: MeasurementType | undefined, data: number[]): string {
    const measured = measuredDistance(grid, type, data)
    if (!measured) {
        return ''
    }
    const distance = `${formatDistance(measured.distance)} ${grid.units}`.trim()
    return measured.cells != null ? `${measured.cells} (${distance})` : distance
}

/**
 * The labels along a measurement, as the app shows them: at every point after the first, the
 * distance from the start up to it — `10 ft`, then `19 ft`.
 */
export function measurementLabels(grid: Grid, type: MeasurementType | undefined, data: number[]): string[] {
    const labels: string[] = []
    for (let end = 4; end <= data.length; end += 2) {
        labels.push(measurementLabel(grid, type, data.slice(0, end)))
    }
    return labels
}

/** A distance with at most one decimal, without a trailing `.0`. */
export function formatDistance(value: number): string {
    return `${Math.round(value * 10) / 10}`
}

/** Cells between two points, each end first nudged a pixel towards the other. */
function nudgedCellDistance(grid: Grid, ax: number, ay: number, bx: number, by: number): number {
    const length = Math.hypot(bx - ax, by - ay)
    if (length > 2) {
        const dx = (bx - ax) / length
        const dy = (by - ay) / length
        ax += dx
        ay += dy
        bx -= dx
        by -= dy
    }
    return grid.cellDistance(ax, ay, bx, by)
}
