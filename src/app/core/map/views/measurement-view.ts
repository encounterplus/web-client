import * as PIXI from 'pixi.js'
import { View } from './view';
import { Grid } from '../models/grid';
import { Measurement } from 'src/app/shared/models/measurement';
import { measurementLabel } from '../models/measure';

export class MeasurementView extends View {
    shape!: PIXI.Graphics
    handles!: PIXI.Graphics
    /** The distance, past the end along the last segment, as the app shows it. */
    distanceText!: PIXI.Text

    constructor(public measurement: Measurement, private grid: Grid) {
        super()
    }

    getPolygon(points: Array<number>): Array<PIXI.Point> {
        var result: Array<PIXI.Point> = []

        for (let i = 0; i < points.length - 1; i = i + 2) {
            result.push(new PIXI.Point(Math.abs(points[i]), Math.abs(points[i+1])))
        }

        return result
    }

    /**
     * Draws the path and its label. The graphics and the text are made once and redrawn, so a
     * measurement being drawn can be redrawn on every pointer move.
     */
    async draw() {
        if (!this.shape) {
            this.shape = new PIXI.Graphics()
            this.handles = new PIXI.Graphics()
            this.distanceText = new PIXI.Text({ text: "", style: { fontFamily: 'Arial', fontSize: 24, fontWeight: 'bold', fill: 0xffffff, align: 'center', stroke: { color: 0x000000, width: 4 } } })
            this.distanceText.anchor.set(0.5, 0.5)
            this.distanceText.resolution = 2
            this.addChild(this.shape)
            this.addChild(this.handles)
            this.addChild(this.distanceText)
        }
        this.clear()

        this.visible = !this.measurement.hidden

        const data = this.measurement.data
        const color = new PIXI.Color(this.measurement.color)

        for(let i = 0; i < data.length - 1; i = i + 2) {
            if (i == 0) {
                this.shape.moveTo(data[i], data[i + 1])
            } else {
                this.shape.lineTo(data[i], data[i + 1])
            }

            this.handles.circle(data[i], data[i + 1], Math.round(this.grid.size / 12)).fill(color)
        }
        this.shape.stroke({ width: 4, color })

        this.drawLabel()
        return this;
    }

    private drawLabel() {
        const data = this.measurement.data
        const text = measurementLabel(this.grid, this.measurement.type, data)
        this.distanceText.visible = text != ""
        if (!this.distanceText.visible) {
            return
        }
        this.distanceText.text = text
        // sized by the grid, as everything else on the map
        const fontSize = Math.max(12, Math.round(this.grid.size * 0.36))
        this.distanceText.style.fontSize = fontSize
        this.distanceText.style.stroke = { color: 0x000000, width: Math.max(2, Math.round(fontSize / 6)) }

        // past the end, along the last segment
        const n = data.length
        const [ax, ay, bx, by] = [data[n - 4], data[n - 3], data[n - 2], data[n - 1]]
        const length = Math.hypot(bx - ax, by - ay)
        const offset = this.grid.size * 0.6 + Math.max(this.distanceText.width, this.distanceText.height) / 2
        const dx = length > 0 ? (bx - ax) / length : 0
        const dy = length > 0 ? (by - ay) / length : -1
        this.distanceText.position.set(bx + dx * offset, by + dy * offset)
    }

    clear() {
        this.shape?.clear()
        this.handles?.clear()
    }
}
