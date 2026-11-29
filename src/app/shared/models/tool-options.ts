import { MeasurementType } from './measurement'

const MEASUREMENT_TYPE_KEY = 'encounterplus.measurementType'

/** What the drawing tools were last set to, kept per browser so the choice survives a reload. */
export class ToolOptions {

    /** How the measure tool counts: `grid` unless the user picked `precise`. */
    static get measurementType(): MeasurementType {
        return Object.values(MeasurementType).find(type => type === read(MEASUREMENT_TYPE_KEY)) ?? MeasurementType.grid
    }

    static set measurementType(value: MeasurementType) {
        write(MEASUREMENT_TYPE_KEY, value)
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
