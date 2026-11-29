import * as PIXI from 'pixi.js';
import { AreaEffect, AreaEffectShape } from 'src/app/shared/models/area-effect';
import { Measurement } from 'src/app/shared/models/measurement';
import { OverlayMetrics } from './overlay-metrics';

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

/** From an object to its delete button's centre, in map pixels at `zoom`. */
function deleteButtonDistance(zoom: number): number {
    return (OverlayMetrics.deleteButtonGap + OverlayMetrics.deleteButtonRadius) / zoom
}

/**
 * Where a selected measurement's delete button goes: past its start, away from the rest of it —
 * the distance label is past the end.
 */
export function measurementDeleteButton(measurement: Measurement, zoom: number): PIXI.Point {
    const data = measurement.data
    const [ax, ay, bx, by] = data.length >= 4 ? data : [data[0] ?? 0, data[1] ?? 0, (data[0] ?? 0) + 1, data[1] ?? 0]
    return behind(ax, ay, Math.atan2(by - ay, bx - ax), deleteButtonDistance(zoom))
}

/**
 * Where a selected area effect's delete button goes: behind its point of origin, clear of the
 * shape — a sphere and a square reach behind it, the shapes running forward from it don't.
 */
export function areaEffectDeleteButton(effect: AreaEffect, zoom: number): PIXI.Point {
    const reach = effect.shape == AreaEffectShape.sphere || effect.shape == AreaEffectShape.cylinder ? effect.radius
        : effect.shape == AreaEffectShape.square ? effect.length
        : 0
    return behind(effect.x, effect.y, effect.angle, reach + deleteButtonDistance(zoom))
}

/** The point `distance` behind (x, y), looking along `angle`. */
function behind(x: number, y: number, angle: number, distance: number): PIXI.Point {
    return new PIXI.Point(x - Math.cos(angle) * distance, y - Math.sin(angle) * distance)
}
