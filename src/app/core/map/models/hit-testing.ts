import * as PIXI from 'pixi.js';
import { AreaEffect, AreaEffectShape } from 'src/app/shared/models/area-effect';
import { Measurement } from 'src/app/shared/models/measurement';
import { OverlayMetrics } from './overlay-metrics';
import { Box, placeLabel, Segment } from './label-placement';

/**
 * What a press lands on: an object's start (a measurement's first point, an area effect's point of
 * origin), its end (a measurement's last point, an area effect's far end), one of a measurement's
 * points between them (its index, counting the first as 0), or its body.
 */
export type Part = 'start' | 'end' | 'body' | number

/** Half a cone's opening, as `AreaEffectView` draws it: 53° in all. */
const coneHalfAngle = 26.5 * Math.PI / 180

/**
 * How far from a point or a line a press still counts as on it, in map pixels: the same on screen
 * at any zoom, as the handles are.
 */
export function hitTolerance(zoom: number): number {
    return OverlayMetrics.hitSlop / zoom
}

/** The distance from `p` to the segment from `a` to `b`. */
export function segmentDistance(p: PIXI.PointData, a: PIXI.PointData, b: PIXI.PointData): number {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const lengthSquared = dx * dx + dy * dy
    const t = lengthSquared == 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared))
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** What part of a measurement a press lands on, its points first, ends before the rest; `null` when it misses. */
export function measurementPart(measurement: Measurement, p: PIXI.PointData, tolerance: number): Part | null {
    const data = measurement.data
    const n = data.length
    if (n < 4) {
        return null
    }
    if (Math.hypot(p.x - data[0], p.y - data[1]) <= tolerance) {
        return 'start'
    }
    if (Math.hypot(p.x - data[n - 2], p.y - data[n - 1]) <= tolerance) {
        return 'end'
    }
    for (let i = 2; i + 2 < n; i += 2) {
        if (Math.hypot(p.x - data[i], p.y - data[i + 1]) <= tolerance) {
            return i / 2
        }
    }
    for (let i = 0; i + 3 < n; i += 2) {
        if (segmentDistance(p, { x: data[i], y: data[i + 1] }, { x: data[i + 2], y: data[i + 3] }) <= tolerance) {
            return 'body'
        }
    }
    return null
}

/** An area effect's far end: `length` from its point of origin, along its angle. */
export function areaEffectEnd(effect: AreaEffect): PIXI.Point {
    return new PIXI.Point(effect.x + effect.length * Math.cos(effect.angle), effect.y + effect.length * Math.sin(effect.angle))
}

/** What part of an area effect a press lands on, its handles first; `null` when it misses. */
export function areaEffectPart(effect: AreaEffect, p: PIXI.PointData, tolerance: number): Part | null {
    if (Math.hypot(p.x - effect.x, p.y - effect.y) <= tolerance) {
        return 'start'
    }
    const end = areaEffectEnd(effect)
    if (Math.hypot(p.x - end.x, p.y - end.y) <= tolerance) {
        return 'end'
    }
    return insideAreaEffect(effect, p) ? 'body' : null
}

/**
 * Whether a point is inside an area effect's shape, as `AreaEffectView` draws it: the point is
 * turned into the effect's own frame, where it runs along +x from its point of origin.
 */
export function insideAreaEffect(effect: AreaEffect, p: PIXI.PointData): boolean {
    const dx = p.x - effect.x
    const dy = p.y - effect.y
    const cos = Math.cos(effect.angle)
    const sin = Math.sin(effect.angle)
    const x = dx * cos + dy * sin
    const y = -dx * sin + dy * cos
    switch (effect.shape) {
        case AreaEffectShape.sphere:
        case AreaEffectShape.cylinder:
            return Math.hypot(dx, dy) <= effect.radius
        case AreaEffectShape.cone:
            return Math.hypot(dx, dy) <= effect.length && Math.abs(Math.atan2(y, x)) <= coneHalfAngle
        case AreaEffectShape.line:
            return x >= 0 && x <= effect.length && Math.abs(y) <= effect.width / 2
        case AreaEffectShape.cube:
            return x >= 0 && x <= effect.length && Math.abs(y) <= effect.length / 2
        case AreaEffectShape.square:
            return Math.abs(x) <= effect.length && Math.abs(y) <= effect.length
        default:
            return false
    }
}

/** The radius of the delete button a selected object shows, in map pixels at `zoom`. */
export function deleteButtonRadius(zoom: number): number {
    return OverlayMetrics.deleteButtonRadius / zoom
}

/** Where a delete button goes, as a label is placed: its centre and its box. */
export type Placement = { center: PIXI.Point, box: Box }

/**
 * Where a selected measurement's delete button goes: beside its last point — the end the player
 * dragged to, usually open map, where the start is usually on a token — across the last segment,
 * so the distance label past the end keeps its place; turned round to where it covers no segment.
 */
export function measurementDeleteButtonPlacement(measurement: Measurement, zoom: number): Placement {
    const data = measurement.data
    const n = data.length
    const end = n >= 2 ? { x: data[n - 2], y: data[n - 1] } : { x: 0, y: 0 }
    const before = n >= 4 ? { x: data[n - 4], y: data[n - 3] } : { x: end.x - 1, y: end.y }
    const length = Math.hypot(end.x - before.x, end.y - before.y)
    const ux = length > 0 ? (end.x - before.x) / length : 1
    const uy = length > 0 ? (end.y - before.y) / length : 0
    const segments: Segment[] = []
    for (let i = 0; i + 3 < n; i += 2) {
        segments.push([{ x: data[i], y: data[i + 1] }, { x: data[i + 2], y: data[i + 3] }])
    }
    return placeDeleteButton(end, { x: -uy, y: ux }, zoom, segments)
}

/** Where a selected measurement's delete button's centre is. */
export function measurementDeleteButton(measurement: Measurement, zoom: number): PIXI.Point {
    return measurementDeleteButtonPlacement(measurement, zoom).center
}

/**
 * Where a selected area effect's delete button goes: beside its far end — where the player
 * dragged to, where its point of origin is usually on a token — across its direction, so the size
 * label past the end keeps its place; turned round to where it is clear of the shape, neither on
 * its outline nor inside it.
 */
export function areaEffectDeleteButtonPlacement(effect: AreaEffect, zoom: number): Placement {
    const end = areaEffectEnd(effect)
    const across = { x: -Math.sin(effect.angle), y: Math.cos(effect.angle) }
    return placeDeleteButton(end, across, zoom, areaEffectOutline(effect), box => boxTouchesAreaEffect(effect, box))
}

/** Where a selected area effect's delete button's centre is. */
export function areaEffectDeleteButton(effect: AreaEffect, zoom: number): PIXI.Point {
    return areaEffectDeleteButtonPlacement(effect, zoom).center
}

function placeDeleteButton(point: PIXI.PointData, preferred: PIXI.PointData, zoom: number, segments: Segment[], blocked?: (box: Box) => boolean): Placement {
    const radius = deleteButtonRadius(zoom)
    return placeLabel(point, preferred, radius, radius, OverlayMetrics.deleteButtonGap / zoom, 2 / zoom, segments, [], blocked)
}

/** Whether a box lies inside an area effect, by its centre and corners. */
function boxTouchesAreaEffect(effect: AreaEffect, box: Box): boolean {
    const points = [
        { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 },
        { x: box.minX, y: box.minY }, { x: box.maxX, y: box.minY },
        { x: box.minX, y: box.maxY }, { x: box.maxX, y: box.maxY },
    ]
    return points.some(point => insideAreaEffect(effect, point))
}

/**
 * An area effect's outline as segments, as `AreaEffectView` draws it: a sphere as a polygon of 24
 * sides, a cone as its two edges and its arc in 8 steps, the others as their rectangles.
 */
export function areaEffectOutline(effect: AreaEffect): Segment[] {
    const cos = Math.cos(effect.angle)
    const sin = Math.sin(effect.angle)
    // a point in the effect's own frame, running along +x from its point of origin
    const at = (x: number, y: number) => ({ x: effect.x + x * cos - y * sin, y: effect.y + x * sin + y * cos })
    let points: PIXI.PointData[]
    switch (effect.shape) {
        case AreaEffectShape.sphere:
        case AreaEffectShape.cylinder:
            points = Array.from({ length: 24 }, (_, i) => at(effect.radius * Math.cos(i * Math.PI / 12), effect.radius * Math.sin(i * Math.PI / 12)))
            break
        case AreaEffectShape.cone:
            points = [at(0, 0), ...Array.from({ length: 9 }, (_, i) => {
                const turn = -coneHalfAngle + i * coneHalfAngle / 4
                return at(effect.length * Math.cos(turn), effect.length * Math.sin(turn))
            })]
            break
        case AreaEffectShape.line:
            points = [at(0, -effect.width / 2), at(effect.length, -effect.width / 2), at(effect.length, effect.width / 2), at(0, effect.width / 2)]
            break
        case AreaEffectShape.cube:
            points = [at(0, -effect.length / 2), at(effect.length, -effect.length / 2), at(effect.length, effect.length / 2), at(0, effect.length / 2)]
            break
        case AreaEffectShape.square:
            points = [at(-effect.length, -effect.length), at(effect.length, -effect.length), at(effect.length, effect.length), at(-effect.length, effect.length)]
            break
        default:
            return []
    }
    return points.map((point, i) => [point, points[(i + 1) % points.length]] as Segment)
}
