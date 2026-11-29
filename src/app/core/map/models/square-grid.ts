import * as PIXI from 'pixi.js'
import { GridSize } from "../views/token-view";
import { Grid, GridInterface } from "./grid";

export class SquareGrid extends Grid implements GridInterface {

    get blockSize(): PIXI.Size {
        return {width: this.size, height: this.size}
    }

    get adjustedSize(): PIXI.Size {
        return {width: this.size, height: this.size}
    }

    get pixelRatio(): number {
        return this.size / Math.max(this.scale, 0.1)
    }

    position(x: number, y: number): PIXI.Point {
        const px = Math.floor((Math.abs(x) - this.offsetX) / this.size)
        const py = Math.floor((Math.abs(y) - this.offsetY) / this.size)
        return new PIXI.Point(px, py)
    }
    
    /**
     * The cell holding a point, as the app finds it for measuring: no `Math.abs`, unlike
     * `position`, which token paths use, and clamped to 0…1024 as the app clamps it.
     */
    cell(x: number, y: number): PIXI.Point {
        const clamp = (value: number) => Math.min(Math.max(value, 0), 1024)
        return new PIXI.Point(
            clamp(Math.floor((x - this.offsetX) / this.size)),
            clamp(Math.floor((y - this.offsetY) / this.size)),
        )
    }

    /** Every step one cell, diagonals too (5-5-5), as the app counts. */
    cellDistance(ax: number, ay: number, bx: number, by: number): number {
        const a = this.cell(ax, ay)
        const b = this.cell(bx, by)
        return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
    }

    gridGraphics(width: number, height: number): PIXI.Graphics {
        let graphics = new PIXI.Graphics();
        // TODO: implement corners style with dashed line

        // columns
        let cols = Math.floor((width + this.size*.9)/ this.size);
        for (let i = 0; i < cols; i++) {
            let x = (i * this.size) + this.offsetX;
            if (x<=width) graphics.moveTo(x, 0).lineTo(x, height)
        }

        // rows
        let rows = Math.ceil((height + this.size*.9)/ this.size);
        for (let i = 0; i < rows; i++) {
            let y = (i * this.size) + this.offsetY;
            if (y<=height) graphics.moveTo(0, y).lineTo(width, y)
        }

        graphics.stroke({ width: 1.0, color: new PIXI.Color(this.color), alpha: this.opacity * 0.8 })
        return graphics
    }

    pathGraphics(path: Array<number>, gridSize: GridSize, color: number, graphics: PIXI.Graphics): PIXI.Graphics {
        graphics.clear()

        for (let i = 0; i < path.length; i=i+2) {
            const pos = this.position(path[i], path[i + 1])

            let x = (pos.x * this.size) + this.offsetX
            let y = (pos.y * this.size) + this.offsetY

            let width = gridSize.width * this.size
            let height = gridSize.height * this.size

            graphics.rect(x, y, width, height).fill(color)
        }

        return graphics
    }

    sizeFromGridSize(gridSize: GridSize): PIXI.Size {
        return {width: gridSize.width * this.size, height: gridSize.height * this.size }
    }

}