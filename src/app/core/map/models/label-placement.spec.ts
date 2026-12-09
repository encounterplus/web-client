import { boxesOverlap, placeLabel, preferredLabelDirection, segmentIntersectsBox, Segment } from './label-placement';

const box = { minX: 0, minY: 0, maxX: 100, maxY: 50 }

describe('label placement', () => {

    describe('a segment against a box', () => {

        it('crosses it when it passes through or ends inside', () => {
            expect(segmentIntersectsBox({ x: -10, y: 25 }, { x: 110, y: 25 }, box)).toBe(true)
            expect(segmentIntersectsBox({ x: 50, y: -10 }, { x: 50, y: 10 }, box)).toBe(true)
            expect(segmentIntersectsBox({ x: 10, y: 10 }, { x: 20, y: 20 }, box)).toBe(true)
            expect(segmentIntersectsBox({ x: -50, y: 100 }, { x: 50, y: 0 }, box)).toBe(true)
        })

        it('misses it when it passes by, parallel or slanted', () => {
            expect(segmentIntersectsBox({ x: -10, y: 60 }, { x: 110, y: 60 }, box)).toBe(false)
            expect(segmentIntersectsBox({ x: 120, y: -10 }, { x: 120, y: 60 }, box)).toBe(false)
            expect(segmentIntersectsBox({ x: -60, y: 100 }, { x: -10, y: 40 }, box)).toBe(false)
            // pointing at it, stopping short
            expect(segmentIntersectsBox({ x: -50, y: 25 }, { x: -1, y: 25 }, box)).toBe(false)
        })
    })

    it('tells overlapping boxes', () => {
        expect(boxesOverlap(box, { minX: 90, minY: 40, maxX: 120, maxY: 60 })).toBe(true)
        expect(boxesOverlap(box, { minX: 100, minY: 0, maxX: 120, maxY: 50 })).toBe(false)
    })

    describe('placing a label', () => {
        const halfWidth = 40, halfHeight = 12, gap = 30, padding = 4

        it('keeps the preferred direction while it is clear', () => {
            const segments: Segment[] = [[{ x: 0, y: 0 }, { x: 100, y: 0 }]]
            const placed = placeLabel({ x: 100, y: 0 }, { x: 1, y: 0 }, halfWidth, halfHeight, gap, padding, segments, [])
            // its near side `gap` past the end
            expect(placed.center.x).toBeCloseTo(170, 6)
            expect(placed.center.y).toBeCloseTo(0, 6)
        })

        it('turns away from a segment its box would cover', () => {
            const segments: Segment[] = [[{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 200, y: -100 }, { x: 200, y: 100 }]]
            const placed = placeLabel({ x: 100, y: 0 }, { x: 1, y: 0 }, halfWidth, halfHeight, gap, padding, segments, [])
            expect(placed.center.x).toBeLessThan(170)
            for (const [a, b] of segments) {
                expect(segmentIntersectsBox(a, b, placed.box)).toBe(false)
            }
        })

        it('turns away from a label placed before it', () => {
            const first = placeLabel({ x: 100, y: 0 }, { x: 1, y: 0 }, halfWidth, halfHeight, gap, padding, [], [])
            const second = placeLabel({ x: 100, y: 0 }, { x: 1, y: 0 }, halfWidth, halfHeight, gap, padding, [], [first.box])
            expect(boxesOverlap(first.box, second.box)).toBe(false)
        })

        it('keeps the preferred direction when none is clear', () => {
            const everywhere: Segment[] = [[{ x: -1000, y: -1000 }, { x: 1000, y: 1000 }], [{ x: -1000, y: 1000 }, { x: 1000, y: -1000 }], [{ x: -1000, y: 0 }, { x: 1000, y: 0 }], [{ x: 0, y: -1000 }, { x: 0, y: 1000 }]]
            const placed = placeLabel({ x: 0, y: 0 }, { x: 1, y: 0 }, 400, 400, gap, padding, everywhere, [])
            expect(placed.center.y).toBeCloseTo(0, 6)
            expect(placed.center.x).toBeGreaterThan(0)
        })
    })

    describe('preferred direction', () => {

        it('runs past the end along the last segment', () => {
            const direction = preferredLabelDirection([0, 0, 0, 100], 1)
            expect(direction.x).toBeCloseTo(0, 6)
            expect(direction.y).toBeCloseTo(1, 6)
        })

        it('points out of a corner, away from both segments', () => {
            // down, then right: the label goes down and left, outside the turn
            const direction = preferredLabelDirection([0, 0, 0, 100, 100, 100], 1)
            expect(direction.x).toBeCloseTo(-Math.SQRT1_2, 6)
            expect(direction.y).toBeCloseTo(Math.SQRT1_2, 6)
        })

        it('crosses the line where it runs straight through', () => {
            const direction = preferredLabelDirection([0, 0, 0, 100, 0, 200], 1)
            expect(Math.abs(direction.x)).toBeCloseTo(1, 6)
            expect(direction.y).toBeCloseTo(0, 6)
        })
    })
})
