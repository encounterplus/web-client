import { Injectable, inject } from '@angular/core';
import { Subject } from 'rxjs';
import { DataService } from './data.service';
import { Message, MessageType } from '../models/message';
import { DiceGroup } from '../models/dice-roll';
import { RunMode } from '../models/app-state';

/**
 * Whose dice this browser shows: none at all, only its own, its own and the GM's, or everyone's.
 * A browser's own dice always play unless it shows none.
 */
export type ShownDice = 'none' | 'mine' | 'gm' | 'everyone';

export const SHOWN_DICE_OPTIONS: ReadonlyArray<{ value: ShownDice, label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'mine', label: 'Mine only' },
  { value: 'gm', label: "Mine and the GM's" },
  { value: 'everyone', label: "Everyone's" },
];

/** The dice's materials, as `ep-dice.js` names them, the default first. */
export const DICE_MATERIALS: ReadonlyArray<{ value: string, label: string }> = [
  { value: 'solid', label: 'Solid' },
  { value: 'gloss', label: 'Gloss' },
  { value: 'steel', label: 'Steel' },
  { value: 'crystal', label: 'Crystal' },
  { value: 'marble', label: 'Marble' },
  { value: 'galaxy', label: 'Galaxy' },
  { value: 'lava', label: 'Lava' },
];

/** The colour of the GM's dice when their message has none: the log's colour for the GM. */
export const GM_DICE_COLOR = '#800080';

/** The longest a log entry waits for its dice, should they never say they landed. */
const LONGEST_HOLD = 15_000;

/** What `ep-dice.js` gives a page, as `window.EPDice`. */
export interface EPDice {
  version: number;
  materials: string[];
  play(roll: { dice: DiceGroup[] }, look: { material?: string, color?: string, own?: boolean }): Promise<{ animated: boolean }>;
  clear(): void;
}

/** The dice a message throws, as `EPDice.play` takes them: a roll's groups or a table roll's dice. */
export function diceOfMessage(message: Message): { dice: DiceGroup[] } | null {
  let content = message?.content;
  if (typeof content == 'string') {
    try {
      content = JSON.parse(content);
    } catch {
      return null;
    }
  }
  if (!content || typeof content != 'object') {
    return null;
  }
  let dice: DiceGroup[] = [];
  if (message.type == MessageType.roll && Array.isArray(content.dice)) {
    dice = content.dice;
  } else if (message.type == MessageType.tableRoll && Array.isArray(content.thrown)) {
    dice = [{ thrown: content.thrown }];
  }
  return dice.some(group => Array.isArray(group?.thrown) && group.thrown.length > 0) ? { dice } : null;
}

/** The setting as stored, else what a browser in `runMode` shows: a TV the GM's dice too. */
export function shownDice(stored: string | null, runMode: RunMode): ShownDice {
  if (SHOWN_DICE_OPTIONS.some(option => option.value == stored)) {
    return stored as ShownDice;
  }
  return runMode == RunMode.tv ? 'gm' : 'mine';
}

/** Whether someone else's roll is shown: everyone's, or the GM's, logged with no sender. */
export function showsOthers(shown: ShownDice, message: Message): boolean {
  return shown == 'everyone' || (shown == 'gm' && !message.source);
}

/**
 * The 3D dice: throws a roll's dice over the client, landing on the faces the app rolled. The
 * renderer is the app's own `ep-dice.js`, loaded the first time dice are thrown, so its dice always
 * match the app's; an app without it shows no dice.
 *
 * Holds a roll's log entry back until its dice have landed, so the thrower doesn't read the result
 * before they see it: `hold` the message id before the message arrives, then the app component
 * asks `takes` for each message it gets, and is handed held ones again by `released`.
 */
@Injectable({ providedIn: 'root' })
export class DiceService {
  private readonly data = inject(DataService);

  private renderer: Promise<EPDice | null> | null = null;

  /** Messages held back until their dice land: the message once it arrived, `null` before. */
  private readonly held = new Map<string, Message | null>();

  /** Messages whose dice were thrown, so the same roll is never thrown twice. */
  private readonly thrown = new Set<string>();

  /** Held messages whose dice have landed, for the log. */
  readonly released = new Subject<Message>();

  get material(): string {
    const stored = localStorage.getItem('diceMaterial');
    return DICE_MATERIALS.some(material => material.value == stored) ? stored! : DICE_MATERIALS[0].value;
  }

  set material(value: string) {
    localStorage.setItem('diceMaterial', value);
  }

  shown(runMode: RunMode): ShownDice {
    return shownDice(localStorage.getItem('showDice'), runMode);
  }

  setShown(value: ShownDice) {
    localStorage.setItem('showDice', value);
  }

  /**
   * Throws the dice of a roll this browser made, holding its log entry back until they land.
   * `messageId` is the message the roll became, when it was logged. Resolves once the dice have
   * landed, or at once when none are shown.
   */
  async throwOwn(roll: { dice: DiceGroup[] } | null, messageId: string | undefined, color: string, runMode: RunMode): Promise<boolean> {
    if (!roll || this.shown(runMode) == 'none' || (messageId && this.thrown.has(messageId))) {
      return false;
    }
    if (messageId) {
      this.hold(messageId);
    }
    try {
      return await this.play(roll, messageId, { material: this.material, color, own: true });
    } finally {
      if (messageId) {
        this.release(messageId);
      }
    }
  }

  /** Throws the dice of someone else's roll, when this browser shows them. */
  throwOthers(message: Message, runMode: RunMode) {
    if (this.held.has(message.id) || this.thrown.has(message.id) || !showsOthers(this.shown(runMode), message)) {
      return;
    }
    const roll = diceOfMessage(message);
    if (!roll) {
      return;
    }
    // the GM's dice keep their colour, as in the app; the rest are in this browser's material
    const look = message.source
      ? { material: this.material, color: message.color || GM_DICE_COLOR, own: false }
      : { material: 'solid', color: message.color || GM_DICE_COLOR, own: false };
    void this.play(roll, message.id, look);
  }

  /** Holds a message back from the log until `release`, which it never outlasts LONGEST_HOLD. */
  hold(messageId: string) {
    if (this.held.has(messageId)) {
      return;
    }
    this.held.set(messageId, null);
    setTimeout(() => this.release(messageId), LONGEST_HOLD);
  }

  /**
   * Whether the log should leave `message` out for now: it is held, and is handed back by
   * `released` once its dice have landed.
   */
  takes(message: Message): boolean {
    if (!this.held.has(message.id)) {
      return false;
    }
    this.held.set(message.id, message);
    return true;
  }

  /** Lets a held message go: to the log, if it arrived meanwhile. */
  release(messageId: string) {
    if (!this.held.has(messageId)) {
      return;
    }
    const message = this.held.get(messageId);
    this.held.delete(messageId);
    if (message) {
      this.released.next(message);
    }
  }

  /** Takes every die off the screen. */
  clear() {
    void this.renderer?.then(renderer => renderer?.clear());
  }

  private async play(roll: { dice: DiceGroup[] }, messageId: string | undefined, look: { material: string, color: string, own: boolean }): Promise<boolean> {
    if (messageId) {
      this.thrown.add(messageId);
      // a long session throws thousands of rolls: forget the oldest
      if (this.thrown.size > 500) {
        this.thrown.delete(this.thrown.values().next().value!);
      }
    }
    const renderer = await this.load();
    if (!renderer) {
      return false;
    }
    try {
      return (await renderer.play(roll, look)).animated;
    } catch (error) {
      console.warn('dice not thrown', error);
      return false;
    }
  }

  /** `ep-dice.js` from the app, loaded once; `null` when the app has none or it can't load. */
  load(): Promise<EPDice | null> {
    if (this.renderer) {
      return this.renderer;
    }
    const existing = (window as any).EPDice as EPDice | undefined;
    if (existing) {
      return this.renderer = Promise.resolve(existing);
    }
    this.renderer = new Promise<EPDice | null>(resolve => {
      const script = document.createElement('script');
      script.src = `${this.data.baseURL}/_app/js/ep-dice.js`;
      script.async = true;
      script.onload = () => resolve((window as any).EPDice ?? null);
      script.onerror = () => {
        console.warn('3D dice not available from the app');
        resolve(null);
      };
      document.head.appendChild(script);
    });
    // an app updated later may have it: try again next time
    void this.renderer.then(renderer => {
      if (!renderer) {
        this.renderer = null;
      }
    });
    return this.renderer;
  }
}
