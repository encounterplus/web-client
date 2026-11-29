import * as PIXI from 'pixi.js'

/**
 * Draws the delete button a selected measurement or area effect shows, for touch screens where
 * there is no Delete key: a red disc with a white bin. Only drawn — the drawing tool hit-tests its
 * position (`measurementDeleteButton`, `areaEffectDeleteButton`).
 */
export function drawDeleteButton(graphics: PIXI.Graphics, center: PIXI.PointData, radius: number): PIXI.Graphics {
    const { x, y } = center
    const r = radius
    graphics.circle(x, y, r).fill(0xdc3545).stroke({ width: Math.max(1, r / 8), color: 0xffffff })
    // lid and its handle
    graphics.rect(x - r * 0.5, y - r * 0.45, r, r * 0.12).fill(0xffffff)
    graphics.rect(x - r * 0.15, y - r * 0.58, r * 0.3, r * 0.13).fill(0xffffff)
    // the bin, with two slots
    graphics.rect(x - r * 0.38, y - r * 0.28, r * 0.76, r * 0.8).fill(0xffffff)
    graphics.rect(x - r * 0.17, y - r * 0.16, r * 0.08, r * 0.56).fill(0xdc3545)
    graphics.rect(x + r * 0.09, y - r * 0.16, r * 0.08, r * 0.56).fill(0xdc3545)
    return graphics
}
