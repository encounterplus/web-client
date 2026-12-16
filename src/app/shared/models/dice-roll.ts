export enum DiceRollType {
    attack = "attack",
    damage = "damage",
    heal = "heal",
    check = "check",
    save = "save"
}

/** What the game system reads from a roll's labelled dice: Daggerheart's "With Hope". */
export interface DiceRollOutcome {
    id: string;
    label: string;
    color?: string;
}

export interface DiceRoll {
    name?: string;
    type?: DiceRollType;
    formula: string;
    result?: number;
    detail?: string;
    outcome?: DiceRollOutcome;
    /** What the roll's dice show besides their values, `{ success: 2 }`: a system's own dice. */
    symbols?: Record<string, number>;
    /** The roll's dice terms; a roll logged before the app kept its dice has none to draw. */
    dice?: DiceGroup[];
}

/** A roll's symbols as the log shows them, by name: `failure 1 · success 3`; empty without. */
export function symbolsText(roll: DiceRoll): string {
    const symbols = roll.symbols ?? {};
    return Object.keys(symbols).sort().map(name => `${name} ${symbols[name]}`).join(' · ');
}

/**
 * A physical die thrown for a roll, as the app sends it: `die` is the die to draw (`d4`…`d20`,
 * `d100` the tens die, or the id of a system's die, `F`), `face` the side on top in the die's own order, `wave` how many explosions
 * or rerolls in it was thrown (0 for the term's own dice), `dropped` a die that doesn't count.
 */
export interface ThrownDie {
    die: string;
    face: number;
    wave?: number;
    dropped?: boolean;
}

/** One die of a group: its value, and for a system's own die, the side it landed on. */
export interface DiceGroupRoll {
    value: number;
    dropped?: boolean;
    side?: number;
    label?: string;
    symbols?: Record<string, number>;
}

/**
 * One dice term of a roll: its label colours, and the dice to draw for it, when there are any. A
 * term of a system's own dice (`4dF`) has `die`, its id, `name` and the `symbols` it shows.
 */
export interface DiceGroup {
    formula?: string;
    label?: string;
    color?: string;
    textColor?: string;
    die?: string;
    name?: string;
    symbols?: Record<string, number>;
    /** Every side of a system's die, side 1 first, for the 3D dice to draw. */
    sides?: { label?: string; image?: string }[];
    rolls?: DiceGroupRoll[];
    thrown?: ThrownDie[];
}
