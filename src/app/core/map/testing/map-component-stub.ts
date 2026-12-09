/**
 * A stand-in for `MapComponent` and the Pixi containers under it.
 *
 * `AppComponent.handleEvent` reaches through `this.mapComponent.mapContainer` on nearly every
 * event, so a spec that drives the reducer needs the whole shape. The real containers need a
 * WebGL context, which the spec runner has no business setting up, so every method here is a
 * spy: the spec asserts which layers a given event redrew rather than what the pixels became.
 *
 * View lookups return null by default, the way an empty map behaves. A spec that wants the
 * "view already on screen" branch overrides one with `.mockReturnValue(tokenViewStub())`.
 */

import { minimalToken } from 'src/app/shared/models/testing/fixtures'
import { Token } from 'src/app/shared/models/token'
import { MapLayer } from 'src/app/shared/models/map'

export function layerStub() {
    return {
        update: vi.fn(),
        draw: vi.fn(),
        updateFogFromData: vi.fn(),
        drawFocus: vi.fn(),
        drawPointer: vi.fn(),
    }
}

export function tokenViewStub(token: Token = minimalToken()) {
    return {
        token,
        controlled: false,
        dragging: false,
        blocked: false,
        draw: vi.fn(),
        update: vi.fn(),
        updateTint: vi.fn(),
        drawPath: vi.fn(),
        updateElevation: vi.fn(),
        updateEffects: vi.fn(),
    }
}

export function tileViewStub(mapLayer: MapLayer = MapLayer.object) {
    return {
        mapLayer,
        tile: null as any,
        draw: vi.fn(),
    }
}

/** A view that only carries its model and redraws — markers, area effects and measurements. */
export function modelViewStub() {
    return {
        marker: null as any,
        areaEffect: null as any,
        measurement: null as any,
        trackedObject: null as any,
        draw: vi.fn(),
        update: vi.fn(),
    }
}

export function mapContainerStub() {
    return {
        w: 1000,
        h: 1000,
        grid: { adjustedSize: { width: 50, height: 50 } },

        visionLayer: layerStub(),
        lightsLayer: layerStub(),
        effectsLayer: layerStub(),
        drawingsLayer: layerStub(),
        markersLayer: layerStub(),
        areaEffectsLayer: layerStub(),
        measurementsLayer: layerStub(),

        update: vi.fn(),
        draw: vi.fn(),
        updateInteraction: vi.fn(),
        updateTurned: vi.fn(),
        resetPaths: vi.fn(),
        updateTokens: vi.fn(),
        drawTokens: vi.fn(),
        updateTiles: vi.fn(),
        drawTiles: vi.fn(),

        tokenViewById: vi.fn().mockReturnValue(null),
        tokenViewByTrackingId: vi.fn().mockReturnValue(null),
        tileViewById: vi.fn().mockReturnValue(null),
        markerViewById: vi.fn().mockReturnValue(null),
        areaEffectViewById: vi.fn().mockReturnValue(null),
        measurementViewById: vi.fn().mockReturnValue(null),
    }
}

export function mapComponentStub() {
    return {
        mapContainer: mapContainerStub(),
        trackedObjectsContainer: {
            update: vi.fn(),
            draw: vi.fn(),
            trackedObjectViewById: vi.fn().mockReturnValue(null),
        },
        viewport: {
            screenWidth: 1920,
            screenHeight: 1080,
            moving: false,
            zooming: false,
            scale: { x: 1 },
            center: { x: 0, y: 0 },
            setZoom: vi.fn(),
            moveCenter: vi.fn(),
            fitWorld: vi.fn(),
            animate: vi.fn(),
        },
        notifyViewportUpdate: vi.fn(),
        convertScreenToMap: vi.fn().mockReturnValue({ x: 0, y: 0 }),
    }
}
