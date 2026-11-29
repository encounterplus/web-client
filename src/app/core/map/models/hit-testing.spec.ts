import { AreaEffectShape } from 'src/app/shared/models/area-effect';
import { minimalAreaEffect, minimalMeasurement } from 'src/app/shared/models/testing/fixtures';
import { areaEffectDeleteButton, areaEffectEnd, areaEffectOutline, areaEffectPart, deleteButtonRadius, hitTolerance, insideAreaEffect, measurementDeleteButton, measurementPart, segmentDistance } from './hit-testing';
import { segmentIntersectsBox } from './label-placement';

describe('hit testing', () => {

    it('measures the distance to a segment, clamped to its ends', () => {
        expect(segmentDistance({ x: 50, y: 10 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(10)
        expect(segmentDistance({ x: 130, y: 40 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(50)
        expect(segmentDistance({ x: 3, y: 4 }, { x: 0, y: 0 }, { x: 0, y: 0 })).toBe(5)
    })

    it('finds a measurement’s ends before its line', () => {
        const measurement = minimalMeasurement({ data: [0, 0, 100, 0] })
        expect(measurementPart(measurement, { x: 2, y: 3 }, 10)).toBe('start')
        expect(measurementPart(measurement, { x: 98, y: -4 }, 10)).toBe('end')
        expect(measurementPart(measurement, { x: 50, y: 8 }, 10)).toBe('body')
        expect(measurementPart(measurement, { x: 50, y: 12 }, 10)).toBeNull()
        expect(measurementPart(minimalMeasurement({ data: [0, 0] }), { x: 0, y: 0 }, 10)).toBeNull()
    })

    it('finds a measurement’s points between its ends by their index', () => {
        const measurement = minimalMeasurement({ data: [0, 0, 100, 0, 100, 100, 200, 100] })
        expect(measurementPart(measurement, { x: 103, y: 2 }, 10)).toBe(1)
        expect(measurementPart(measurement, { x: 98, y: 101 }, 10)).toBe(2)
        expect(measurementPart(measurement, { x: 100, y: 50 }, 10)).toBe('body')
        expect(measurementPart(measurement, { x: 199, y: 100 }, 10)).toBe('end')
    })

    it('finds an area effect’s point of origin and far end before its shape', () => {
        const effect = minimalAreaEffect({ x: 100, y: 100, length: 80, radius: 80, angle: Math.PI / 2 })
        expect(areaEffectEnd(effect).x).toBeCloseTo(100, 6)
        expect(areaEffectEnd(effect).y).toBeCloseTo(180, 6)
        expect(areaEffectPart(effect, { x: 104, y: 98 }, 10)).toBe('start')
        expect(areaEffectPart(effect, { x: 100, y: 176 }, 10)).toBe('end')
        expect(areaEffectPart(effect, { x: 140, y: 100 }, 10)).toBe('body')
        expect(areaEffectPart(effect, { x: 200, y: 100 }, 10)).toBeNull()
    })

    describe('inside each shape', () => {
        const at = (shape: AreaEffectShape, values = {}) => minimalAreaEffect({ shape, x: 0, y: 0, length: 100, radius: 100, width: 20, angle: 0, ...values })

        it('a sphere is its radius around the origin', () => {
            expect(insideAreaEffect(at(AreaEffectShape.sphere), { x: -70, y: 70 })).toBeTrue()
            expect(insideAreaEffect(at(AreaEffectShape.sphere), { x: -80, y: 80 })).toBeFalse()
        })

        it('a cone opens 53° along its angle', () => {
            const cone = at(AreaEffectShape.cone, { angle: Math.PI / 2 })
            expect(insideAreaEffect(cone, { x: 0, y: 90 })).toBeTrue()
            expect(insideAreaEffect(cone, { x: 40, y: 85 })).toBeTrue()
            expect(insideAreaEffect(cone, { x: 60, y: 60 })).toBeFalse()
            expect(insideAreaEffect(cone, { x: 0, y: -50 })).toBeFalse()
        })

        it('a line runs forward, its width across', () => {
            expect(insideAreaEffect(at(AreaEffectShape.line), { x: 90, y: 9 })).toBeTrue()
            expect(insideAreaEffect(at(AreaEffectShape.line), { x: 90, y: 11 })).toBeFalse()
            expect(insideAreaEffect(at(AreaEffectShape.line), { x: -5, y: 0 })).toBeFalse()
        })

        it('a cube runs forward from a face; a square reaches its length each way', () => {
            expect(insideAreaEffect(at(AreaEffectShape.cube), { x: 90, y: 45 })).toBeTrue()
            expect(insideAreaEffect(at(AreaEffectShape.cube), { x: -10, y: 0 })).toBeFalse()
            expect(insideAreaEffect(at(AreaEffectShape.square), { x: -90, y: 90 })).toBeTrue()
            expect(insideAreaEffect(at(AreaEffectShape.square), { x: -110, y: 0 })).toBeFalse()
        })
    })

    it('keeps what a press may hit one size on screen, whatever the zoom', () => {
        expect(hitTolerance(2)).toBe(hitTolerance(1) / 2)
        expect(deleteButtonRadius(0.5)).toBe(deleteButtonRadius(1) * 2)
        const measurement = minimalMeasurement({ data: [100, 100, 300, 100] })
        expect(measurementDeleteButton(measurement, 0.5).y - 100).toBeCloseTo((measurementDeleteButton(measurement, 1).y - 100) * 2, 6)
    })

    it('puts a measurement’s delete button beside its end, across the last segment, away from the start', () => {
        const measurement = minimalMeasurement({ data: [100, 100, 300, 100] })
        const button = measurementDeleteButton(measurement, 1)
        expect(button.x).toBeCloseTo(300, 6)
        expect(button.y).toBeGreaterThan(100)
        expect(measurementPart(measurement, button, 10)).toBeNull()
    })

    it('turns a measurement’s delete button away from a segment it would cover', () => {
        // the line comes back under its end, where the button would go
        const measurement = minimalMeasurement({ data: [300, 130, 100, 130, 100, 100, 300, 100] })
        const button = measurementDeleteButton(measurement, 1)
        expect(measurementPart(measurement, button, 14)).toBeNull()
        // off the spot straight across the end, which the returning line covers
        expect(Math.hypot(button.x - 300, button.y - 130)).toBeGreaterThan(1)
    })

    describe('an area effect’s delete button', () => {
        const shapes = [AreaEffectShape.sphere, AreaEffectShape.cone, AreaEffectShape.line, AreaEffectShape.cube, AreaEffectShape.square]

        for (const shape of shapes) {
            it(`sits beside the far end of a ${shape}, clear of its shape`, () => {
                const effect = minimalAreaEffect({ shape, x: 100, y: 100, radius: 120, length: 120, width: 50, angle: 0.3 })
                const button = areaEffectDeleteButton(effect, 1)
                const radius = deleteButtonRadius(1)
                const box = { minX: button.x - radius, minY: button.y - radius, maxX: button.x + radius, maxY: button.y + radius }
                expect(insideAreaEffect(effect, button)).toBeFalse()
                expect(areaEffectOutline(effect).some(([a, b]) => segmentIntersectsBox(a, b, box))).toBeFalse()
                // nearer the far end than the point of origin, where the token usually is
                const end = areaEffectEnd(effect)
                expect(Math.hypot(button.x - end.x, button.y - end.y)).toBeLessThan(Math.hypot(button.x - effect.x, button.y - effect.y))
            })
        }
    })
})
