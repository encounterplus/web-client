import * as PIXI from 'pixi.js';

/** An axis-aligned box, in map pixels. */
export interface Box {
    minX: number
    minY: number
    maxX: number
    maxY: number
}

/** A segment between two points, in map pixels. */
export type Segment = [PIXI.PointData, PIXI.PointData]

/** Whether two boxes overlap. */
export function boxesOverlap(a: Box, b: Box): boolean {
    return a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY
}

/**
 * Whether a segment crosses or lies in a box: the segment clipped to the box's four sides
 * (Liang–Barsky) leaves something.
 */
export function segmentIntersectsBox(a: PIXI.PointData, b: PIXI.PointData, box: Box): boolean {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const p = [-dx, dx, -dy, dy]
    const q = [a.x - box.minX, box.maxX - a.x, a.y - box.minY, box.maxY - a.y]
    let t0 = 0
    let t1 = 1
    for (let i = 0; i < 4; i++) {
        if (p[i] == 0) {
            // parallel to this side: outside it, or never crossing it
            if (q[i] < 0) {
                return false
            }
            continue
        }
        const t = q[i] / p[i]
        if (p[i] < 0) {
            if (t > t1) {
                return false
            }
            t0 = Math.max(t0, t)
        } else {
            if (t < t0) {
                return false
            }
            t1 = Math.min(t1, t)
        }
    }
    return t0 <= t1
}

/** The directions tried around a point, as turns from the preferred one, closest first. */
const turns = [0, 1, -1, 2, -2, 3, -3, 4].map(step => step * Math.PI / 4)

/**
 * Where a label goes beside a point, clear of the lines and of labels already placed: the first
 * direction, from the preferred one round to its opposite, in which the label's box — `gap` from
 * the point at its near side, grown by `padding` — crosses no segment, no box in `taken`, and isn't
 * `blocked` (inside a shape, say). When none is clear, the preferred one. The delete buttons are
 * placed the same way.
 *
 * @param halfWidth Half the label's width, in map pixels; `halfHeight` likewise.
 * @returns The label's centre and its box, to add to `taken` for the next label.
 */
export function placeLabel(
    point: PIXI.PointData,
    preferred: PIXI.PointData,
    halfWidth: number,
    halfHeight: number,
    gap: number,
    padding: number,
    segments: Segment[],
    taken: Box[],
    blocked?: (box: Box) => boolean,
): { center: PIXI.Point, box: Box } {
    const length = Math.hypot(preferred.x, preferred.y)
    const base = length > 0 ? Math.atan2(preferred.y, preferred.x) : -Math.PI / 2
    let first: { center: PIXI.Point, box: Box } | undefined
    for (const turn of turns) {
        const dx = Math.cos(base + turn)
        const dy = Math.sin(base + turn)
        // the centre sits so the side facing the point is `gap` away
        const distance = gap + Math.abs(dx) * halfWidth + Math.abs(dy) * halfHeight
        const center = new PIXI.Point(point.x + dx * distance, point.y + dy * distance)
        const box: Box = {
            minX: center.x - halfWidth - padding,
            minY: center.y - halfHeight - padding,
            maxX: center.x + halfWidth + padding,
            maxY: center.y + halfHeight + padding,
        }
        const candidate = { center, box }
        first ??= candidate
        const clear = !segments.some(([a, b]) => segmentIntersectsBox(a, b, box))
            && !taken.some(other => boxesOverlap(other, box))
            && !blocked?.(box)
        if (clear) {
            return candidate
        }
    }
    return first!
}

/**
 * The direction a label at a measurement's point would rather go: past the last point along the
 * last segment; at a point between, out of the corner — away from both segments meeting there —
 * or across the line where it runs straight through.
 */
export function preferredLabelDirection(data: number[], index: number): PIXI.Point {
    const n = data.length / 2
    const at = (i: number) => new PIXI.Point(data[2 * i], data[2 * i + 1])
    const unit = (from: PIXI.Point, to: PIXI.Point) => {
        const length = Math.hypot(to.x - from.x, to.y - from.y)
        return length > 0 ? new PIXI.Point((to.x - from.x) / length, (to.y - from.y) / length) : new PIXI.Point(0, 0)
    }
    const point = at(index)
    const incoming = unit(at(index - 1), point)
    if (index >= n - 1) {
        return incoming.x == 0 && incoming.y == 0 ? new PIXI.Point(0, -1) : incoming
    }
    // towards the neighbours; the label goes the other way from both
    const back = new PIXI.Point(-incoming.x, -incoming.y)
    const forward = unit(point, at(index + 1))
    const sum = new PIXI.Point(back.x + forward.x, back.y + forward.y)
    const length = Math.hypot(sum.x, sum.y)
    if (length < 1e-3) {
        // straight through: across the line
        return new PIXI.Point(-incoming.y, incoming.x)
    }
    return new PIXI.Point(-sum.x / length, -sum.y / length)
}
