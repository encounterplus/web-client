import { AreaEffectShape } from 'src/app/shared/models/area-effect';
import { minimalAreaEffect, minimalMeasurement } from 'src/app/shared/models/testing/fixtures';
import { areaEffectDeleteButton, areaEffectEnd, areaEffectPart, deleteButtonRadius, hitTolerance, insideAreaEffect, measurementDeleteButton, measurementPart, segmentDistance } from './hit-testing';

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
        expect(100 - measurementDeleteButton(measurement, 0.5).x).toBeCloseTo((100 - measurementDeleteButton(measurement, 1).x) * 2, 6)
    })

    it('puts delete buttons clear of the object', () => {
        const measurement = minimalMeasurement({ data: [100, 100, 300, 100] })
        const button = measurementDeleteButton(measurement, 1)
        expect(button.y).toBe(100)
        expect(button.x).toBeLessThan(100)
        expect(measurementPart(measurement, button, 10)).toBeNull()

        const sphere = minimalAreaEffect({ shape: AreaEffectShape.sphere, x: 100, y: 100, radius: 100, length: 100, angle: 0 })
        expect(insideAreaEffect(sphere, areaEffectDeleteButton(sphere, 1))).toBeFalse()
    })
})
