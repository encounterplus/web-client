import { MeasurementType } from './measurement'
import { AreaEffectShape } from './area-effect'

const MEASUREMENT_TYPE_KEY = 'encounterplus.measurementType'
const AREA_EFFECT_SHAPE_KEY = 'encounterplus.areaEffectShape'
const SNAPS_KEY = 'encounterplus.snapToGrid'
const KEEPS_MEASUREMENTS_KEY = 'encounterplus.keepMeasurements'

/** What the drawing tools were last set to, kept per browser so the choice survives a reload. */
export class ToolOptions {

    /** How the measure tool counts: `grid` unless the user picked `precise`. */
    static get measurementType(): MeasurementType {
        return Object.values(MeasurementType).find(type => type === read(MEASUREMENT_TYPE_KEY)) ?? MeasurementType.grid
    }

    static set measurementType(value: MeasurementType) {
        write(MEASUREMENT_TYPE_KEY, value)
    }

    /** The shape the area effect tool places: a sphere unless the user picked another. */
    static get areaEffectShape(): AreaEffectShape {
        return Object.values(AreaEffectShape).find(shape => shape === read(AREA_EFFECT_SHAPE_KEY)) ?? AreaEffectShape.sphere
    }

    static set areaEffectShape(value: AreaEffectShape) {
        write(AREA_EFFECT_SHAPE_KEY, value)
    }

    /**
     * Whether measurements and area effects snap to the grid, as the app's snap switch: on unless
     * the user turned it off. Alt flips it for one drag.
     */
    static get snaps(): boolean {
        return read(SNAPS_KEY) != 'false'
    }

    static set snaps(value: boolean) {
        write(SNAPS_KEY, value ? 'true' : 'false')
    }

    /**
     * Whether the measure tool keeps what it draws on the map: on unless the user turned it off.
     * Off, a measurement is the app's temporary ruler — drawn only here, gone on release, never sent.
     */
    static get keepsMeasurements(): boolean {
        return read(KEEPS_MEASUREMENTS_KEY) != 'false'
    }

    static set keepsMeasurements(value: boolean) {
        write(KEEPS_MEASUREMENTS_KEY, value ? 'true' : 'false')
    }
}

/** Choices made this page load, kept only where the browser has no storage, as a private window. */
const memory = new Map<string, string>()

function read(key: string): string | null {
    try {
        return localStorage.getItem(key)
    } catch {
        return memory.get(key) ?? null
    }
}

function write(key: string, value: string) {
    try {
        localStorage.setItem(key, value)
    } catch {
        // kept in memory until the page closes
        memory.set(key, value)
    }
}
