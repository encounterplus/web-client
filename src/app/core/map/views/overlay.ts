import * as PIXI from 'pixi.js'
import { OverlayMetrics } from '../models/overlay-metrics';
import { drawDeleteButton } from './delete-button';

/**
 * A point's handle, as the app draws it: a white disc with a light black outline and a soft
 * shadow, holding a dot in the object's colour. Drawn around (0, 0) at screen size: place it with
 * `placeOverlay`.
 */
export function makeHandle(color: PIXI.ColorSource): PIXI.Graphics {
    const r = OverlayMetrics.handleRadius
    return new PIXI.Graphics()
        // the shadow, a little below
        .circle(0, 1.5, r + 1.5).fill({ color: 0x000000, alpha: 0.18 })
        .circle(0, 1, r + 0.5).fill({ color: 0x000000, alpha: 0.18 })
        .circle(0, 0, r).fill(0xffffff).stroke({ width: 1, color: 0x000000, alpha: 0.3 })
        .circle(0, 0, r * 0.62).fill(color)
}

/** A distance label, as the app writes them: bold white with a shadow, at screen size. */
export function makeLabel(): PIXI.Text {
    const label = new PIXI.Text({
        text: "",
        style: {
            fontFamily: '-apple-system, Helvetica, Arial',
            fontSize: OverlayMetrics.labelFontSize,
            fontWeight: 'bold',
            fill: 0xffffff,
            align: 'center',
            dropShadow: { color: 0x000000, alpha: 0.7, blur: 3, distance: 1, angle: Math.PI / 2 },
        },
    })
    label.anchor.set(0.5, 0.5)
    label.resolution = Math.max(2, window.devicePixelRatio || 1)
    return label
}

/** The delete button, at screen size around (0, 0). */
export function makeDeleteButton(): PIXI.Graphics {
    return drawDeleteButton(new PIXI.Graphics(), { x: 0, y: 0 }, OverlayMetrics.deleteButtonRadius)
}

/**
 * Puts something drawn at screen size at a map point, scaled against the zoom so it stays one size
 * on screen.
 */
export function placeOverlay(overlay: PIXI.Container, point: PIXI.PointData, zoom: number) {
    overlay.position.set(point.x, point.y)
    overlay.scale.set(1 / zoom)
}

/**
 * Where a label goes so its near side is `gap` screen points from `point` along the unit vector
 * (dx, dy), in map pixels: the label's own size counts, so long text doesn't run back over the point.
 */
export function labelPosition(label: PIXI.Text, point: PIXI.PointData, dx: number, dy: number, zoom: number): PIXI.Point {
    // the label's size on screen, before the scale `placeOverlay` gives it
    const halfWidth = label.width / Math.abs(label.scale.x) / 2
    const halfHeight = label.height / Math.abs(label.scale.y) / 2
    // how far the centre sits from the edge facing the point, along (dx, dy)
    const reach = Math.abs(dx) * halfWidth + Math.abs(dy) * halfHeight
    const distance = (OverlayMetrics.labelGap + reach) / zoom
    return new PIXI.Point(point.x + dx * distance, point.y + dy * distance)
}
