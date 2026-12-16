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
    /** The roll's dice terms; a roll logged before the app kept its dice has none to draw. */
    dice?: DiceGroup[];
}

/**
 * A physical die thrown for a roll, as the app sends it: `die` is the die to draw (`d4`…`d20`,
 * `d100` the tens die), `face` the side on top in the die's own order, `wave` how many explosions
 * or rerolls in it was thrown (0 for the term's own dice), `dropped` a die that doesn't count.
 */
export interface ThrownDie {
    die: string;
    face: number;
    wave?: number;
    dropped?: boolean;
}

/** One dice term of a roll: its label colours, and the dice to draw for it, when there are any. */
export interface DiceGroup {
    formula?: string;
    label?: string;
    color?: string;
    textColor?: string;
    thrown?: ThrownDie[];
}
