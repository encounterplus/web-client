import { AreaEffectShape } from 'src/app/shared/models/area-effect';
import { minimalAreaEffect, minimalMeasurement } from 'src/app/shared/models/testing/fixtures';
import { SquareGrid } from '../models/square-grid';
import { AreaEffectView } from './area-effect-view';
import { MeasurementView } from './measurement-view';

const grid = Object.assign(new SquareGrid(), { size: 50, scale: 5, units: 'ft' })

describe('handles', () => {

    describe('on an area effect', () => {
        async function drawn(values: Partial<AreaEffectView>) {
            const view = Object.assign(new AreaEffectView(minimalAreaEffect({ shape: AreaEffectShape.cone, x: 0, y: 0, length: 100, radius: 100 }), grid), values)
            await view.draw()
            return view
        }

        it('show on a draft, without the delete button', async () => {
            const view = await drawn({ draft: true })
            expect(view.handlesGraphics.visible).toBeTrue()
            expect(view.handlesGraphics.children[2].visible).toBeFalse()
        })

        it('show with the delete button while selected', async () => {
            const view = await drawn({ selected: true })
            expect(view.handlesGraphics.visible).toBeTrue()
            expect(view.handlesGraphics.children[2].visible).toBeTrue()
        })

        it('stay hidden otherwise', async () => {
            const view = await drawn({})
            expect(view.handlesGraphics.visible).toBeFalse()
            expect(view.sizeLabel?.visible).toBeFalse()
        })

        it('come with the size label, selected or a draft', async () => {
            const selected = await drawn({ selected: true })
            expect(selected.sizeLabel?.visible).toBeTrue()
            expect(selected.sizeLabel?.text).toBe('10 ft')
            const draft = await drawn({ draft: true })
            expect(draft.sizeLabel?.visible).toBeTrue()
        })

        it('keep one size label across draws', async () => {
            const view = await drawn({ selected: true })
            const label = view.sizeLabel
            await view.draw()
            expect(view.sizeLabel).toBe(label)
            expect(view.children).toContain(label!)
        })

        it('keep one size on screen', async () => {
            const view = await drawn({ selected: true })
            view.applyZoom(2)
            expect(view.handlesGraphics.children[0].scale.x).toBe(0.5)
        })
    })

    describe('on a measurement', () => {

        it('show on every point, a draft included, the delete button only while selected and still', async () => {
            const view = new MeasurementView(minimalMeasurement({ data: [0, 0, 100, 0, 100, 100] }), grid)
            view.draft = true
            view.selected = true
            await view.draw()
            expect(view.handles.children.length).toBe(3)
            expect(view.handles.visible).toBeTrue()
            expect(view.deleteButton.visible).toBeFalse()

            view.draft = false
            view.applySelection()
            expect(view.deleteButton.visible).toBeTrue()
        })

        it('are dots in its colour while it is neither selected nor a draft', async () => {
            const view = new MeasurementView(minimalMeasurement({ data: [0, 0, 100, 0] }), grid)
            await view.draw()
            expect(view.handles.visible).toBeFalse()
            expect(view.dots.visible).toBeTrue()

            view.selected = true
            view.applySelection()
            expect(view.handles.visible).toBeTrue()
            expect(view.dots.visible).toBeFalse()
        })

        it('label every point after the first', async () => {
            const view = new MeasurementView(minimalMeasurement({ data: [0, 0, 0, 100, 60, 180] }), grid)
            await view.draw()
            expect(view.labels.children.map(label => label.text)).toEqual(['10 ft', '20 ft'])
        })
    })
})
