import * as PIXI from 'pixi.js'
import { View } from './view';
import { Grid } from '../models/grid';
import { Measurement } from 'src/app/shared/models/measurement';
import { measurementLabels } from '../models/measure';
import { measurementDeleteButtonPlacement } from '../models/hit-testing';
import { makeDeleteButton, makeHandle, makeLabel, placeOverlay } from './overlay';
import { Box, placeLabel, preferredLabelDirection, Segment } from '../models/label-placement';
import { OverlayMetrics } from '../models/overlay-metrics';

export class MeasurementView extends View {
    shape!: PIXI.Graphics
    /** A dot in the measurement's colour on every point, while it isn't selected or a draft. */
    dots!: PIXI.Graphics
    /** A handle on every point, as the app draws them, while selected or a draft. */
    handles!: PIXI.Container
    /** The distance so far at every point after the first. */
    labels!: PIXI.Container<PIXI.Text>
    /** Shown while selected, for touch screens. */
    deleteButton!: PIXI.Graphics

    /** Whether the measure tool has it selected. */
    selected = false
    /** Whether the measure tool is dragging it: its draft is shown instead. */
    editing = false
    /** Whether this is the measure tool's draft, being drawn or dragged: no delete button. */
    draft = false
    /** Screen pixels per map pixel: handles and labels keep one size on screen. */
    zoom = 1

    /** The colour the handles were made in, so they are made again only when it changes. */
    private handleColor?: string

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
     * Draws the path, its handles and labels. What can be kept is kept — a measurement being drawn
     * is redrawn on every pointer move.
     */
    async draw() {
        if (!this.shape) {
            this.shape = new PIXI.Graphics()
            this.dots = new PIXI.Graphics()
            this.handles = new PIXI.Container()
            this.labels = new PIXI.Container<PIXI.Text>()
            this.deleteButton = makeDeleteButton()
            this.addChild(this.shape, this.dots, this.handles, this.labels, this.deleteButton)
        }
        this.shape.clear()
        this.dots.clear()

        const data = this.measurement.data
        const color = new PIXI.Color(this.measurement.color)
        for (let i = 0; i + 1 < data.length; i += 2) {
            if (i == 0) {
                this.shape.moveTo(data[i], data[i + 1])
            } else {
                this.shape.lineTo(data[i], data[i + 1])
            }
        }
        this.shape.stroke({ width: 4, color })
        for (let i = 0; i + 1 < data.length; i += 2) {
            this.dots.circle(data[i], data[i + 1], Math.round(this.grid.size / 12)).fill(color)
        }

        // one handle a point
        const points = Math.floor(data.length / 2)
        if (this.handleColor != this.measurement.color) {
            this.handleColor = this.measurement.color
            for (const handle of this.handles.removeChildren()) {
                handle.destroy()
            }
        }
        while (this.handles.children.length > points) {
            this.handles.removeChildAt(this.handles.children.length - 1).destroy()
        }
        while (this.handles.children.length < points) {
            this.handles.addChild(makeHandle(color))
        }

        // one label a point after the first
        const texts = measurementLabels(this.grid, this.measurement.type, data)
        while (this.labels.children.length > texts.length) {
            this.labels.removeChildAt(this.labels.children.length - 1).destroy()
        }
        while (this.labels.children.length < texts.length) {
            this.labels.addChild(makeLabel())
        }
        texts.forEach((text, i) => this.labels.children[i].text = text)

        this.applySelection()
        return this;
    }

    /** Takes a new zoom: handles, labels and the delete button stay one size on screen. */
    applyZoom(zoom: number) {
        this.zoom = zoom
        if (this.shape) {
            this.layoutOverlays()
        }
    }

    /** Shows `selected` and `editing` without drawing again; the labels make room for the delete button. */
    applySelection() {
        this.visible = !this.measurement.hidden && !this.editing
        if (this.handles) {
            // handles to grab while it can be changed, dots otherwise
            this.handles.visible = this.selected || this.draft
            this.dots.visible = !this.handles.visible
        }
        if (this.deleteButton) {
            this.deleteButton.visible = this.selected && !this.draft && this.measurement.data.length >= 4
            this.layoutOverlays()
        }
    }

    /**
     * Places what is drawn at screen size: handles on the points, and each label beside its point
     * where it covers no segment and no label before it — past the end for the last, out of the
     * corner for the others, else the nearest clear direction (`placeLabel`).
     */
    private layoutOverlays() {
        const data = this.measurement.data
        const zoom = this.zoom
        this.handles.children.forEach((handle, i) => placeOverlay(handle, { x: data[2 * i], y: data[2 * i + 1] }, zoom))

        const segments: Segment[] = []
        for (let i = 0; i + 3 < data.length; i += 2) {
            segments.push([{ x: data[i], y: data[i + 1] }, { x: data[i + 2], y: data[i + 3] }])
        }
        // the delete button first, beside the end; the labels keep clear of it while it shows
        const button = data.length >= 4 ? measurementDeleteButtonPlacement(this.measurement, zoom) : null
        if (button) {
            placeOverlay(this.deleteButton, button.center, zoom)
        }
        const taken: Box[] = button && this.deleteButton.visible ? [button.box] : []
        this.labels.children.forEach((label, i) => {
            // label i is at point i + 1
            const index = i + 1
            label.visible = label.text != ""
            label.scale.set(1 / zoom)
            // the label's size on screen, before the scale, over the zoom
            const halfWidth = label.width / Math.abs(label.scale.x) / 2 / zoom
            const halfHeight = label.height / Math.abs(label.scale.y) / 2 / zoom
            const placed = placeLabel(
                { x: data[2 * index], y: data[2 * index + 1] },
                preferredLabelDirection(data, index),
                halfWidth, halfHeight,
                OverlayMetrics.labelGap / zoom,
                OverlayMetrics.labelPadding / zoom,
                segments, taken,
            )
            label.position.copyFrom(placed.center)
            taken.push(placed.box)
        })
    }

    clear() {
        this.shape?.clear()
        this.dots?.clear()
    }
}
