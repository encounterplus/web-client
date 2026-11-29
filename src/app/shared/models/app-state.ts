import { Screen, ScreenInteraction, SharedVision } from './screen'
import { Grid } from 'src/app/core/map/models/grid'
import { Game, emptyGame } from './game'
import { Map } from './map'
import { Combatant } from './combatant'
import { Message } from './message'
import { SquareGrid } from 'src/app/core/map/models/square-grid'
import { TrackedObject } from './tracked-object'
import { Token } from './token'
import { Measurement } from './measurement'
import { AreaEffect } from './area-effect'
import { signal } from '@angular/core'
import { Utils } from '../utils'

export enum ViewMode {
  dm = "dm",
  player = "player",
  spectator = "spectator",
}

export enum RunMode {
  normal = "normal",
  tv = "tv",
}

// The raw values come from the query string and localStorage, so they are
// arbitrary strings: anything that is not a known mode reads back as undefined
// and the caller picks the default.
export function parseViewMode(value: string | null): ViewMode | undefined {
  return Object.values(ViewMode).find(mode => mode === value)
}

export function parseRunMode(value: string | null): RunMode | undefined {
  return Object.values(RunMode).find(mode => mode === value)
}

/**
 * Which tokens a signed-in player controls, from their session: the app decides, so the client
 * matches what it accepts.
 */
export interface TokenControl {
  playerId: string
  /** The entities the player plays in the campaign being played. */
  characterIds: string[]
}

/** The token control a session gives: only a signed-in player's. */
export function tokenControl(session: { role: string, player?: { id: string }, characters?: { id: string }[] } | null): TokenControl | undefined {
  if (session?.role !== 'player' || !session.player) {
    return undefined
  }
  return { playerId: session.player.id, characterIds: (session.characters ?? []).map(character => character.id) }
}

export class AppState {
  map?: Map
  game: Game = emptyGame()
  screen: Screen = {
    overlayHandoutStyle: "",
    interaction: ScreenInteraction.none,
    sharedVision: SharedVision.never,
    tableTopMode: false,
    scrollLock: false,
    width: 0,
    height: 0,
  }
  messages: Array<Message> = []
  trackedObjects: Array<TrackedObject> = []
  grid: Grid = new SquareGrid()
  // isDirty: boolean = false
  paused: boolean = false
  version: string = ""
  build: number = 0
  readCount: number = 0

  viewMode: ViewMode = ViewMode.player
  runMode: RunMode = RunMode.normal
  // Null when no ?device= parameter was given; ToolbarComponent.showExit reads
  // that distinction, so an empty-string default would not do.
  device: string | null = ""
  allInteractions = false

  /**
   * A signed-in player's tokens, decided by the app (their characters', and tokens the GM gave
   * them); undefined for guests, the GM and apps without sign-in, who control no token.
   */
  tokenControl?: TokenControl

  /** Whether the client is signed in as the GM, from its session. */
  isGM = false

  /** The signed-in account's colour (`#rrggbb`), as the GM set it in the app; from the session. */
  playerColor?: string

  /**
   * The colour this client draws in — its pointer, measurements and area effects: the signed-in
   * account's, as the app shows its messages, else the one this browser picked in Settings.
   */
  get userColor(): string {
    return this.playerColor || Utils.userColor()
  }

  /**
   * Whether this client controls a token: moves it with remote interaction set to own tokens,
   * sees through it, follows it. Only a signed-in player controls any.
   */
  controls(token: Token): boolean {
    const control = this.tokenControl
    if (!control) {
      return false
    }
    if (token.controlledBy == "all") {
      return true
    }
    if (token.controlledBy) {
      // the GM's choice replaces the character's player
      return token.controlledBy == control.playerId
    }
    return token.entityId != null && control.characterIds.includes(token.entityId)
  }

  /**
   * Whether this client may open a token's entity page, such as its stat block: the GM any token's,
   * a signed-in player only a token they control.
   */
  mayShowEntity(token: Token): boolean {
    return token.reference != null && (this.isGM || this.controls(token))
  }

  /**
   * Whether this client may change or delete a measurement: the GM any, a signed-in player one
   * they drew. As the app decides (`WebServerManager.mayChange(createdBy:access:)`), so the client
   * offers only what the app accepts; nobody changes anything while the map isn't interactive.
   */
  mayChangeMeasurement(measurement: Measurement): boolean {
    if (this.screen.interaction == ScreenInteraction.none) {
      return false
    }
    return this.isGM || this.placedByMe(measurement.createdBy)
  }

  /**
   * Whether this client may change or delete an area effect: the GM any; a signed-in player one
   * they placed, or one coming from a token they may move — any token with every interaction
   * allowed, else one they control — never a locked one. As the app decides
   * (`WebServerManager.mayChange(createdBy:sourceEntityId:…)`).
   */
  mayChangeAreaEffect(effect: AreaEffect): boolean {
    if (this.screen.interaction == ScreenInteraction.none) {
      return false
    }
    if (this.isGM) {
      return true
    }
    if (effect.locked) {
      return false
    }
    if (this.placedByMe(effect.createdBy)) {
      return true
    }
    // an effect no token gave off, and no player placed, is the GM's
    const source = effect.source ? this.map?.tokens.find(token => token.id == effect.source) : undefined
    return source != null && this.maySource(source)
  }

  /**
   * Whether this client may name a token as an area effect's `source`, and change effects coming
   * from it: the GM any token; a signed-in player any with every interaction allowed, else one they
   * control. The app's own rule (`WebServerManager.mayMove`), which, unlike dragging tokens here
   * (`TokenView`), allows players hostile tokens too.
   */
  maySource(token: Token): boolean {
    if (this.screen.interaction == ScreenInteraction.none) {
      return false
    }
    if (this.isGM) {
      return true
    }
    if (!this.tokenControl) {
      // a guest, who can't play
      return false
    }
    return this.screen.interaction == ScreenInteraction.all || this.controls(token)
  }

  /** Whether `createdBy` names the signed-in player. */
  private placedByMe(createdBy: string | undefined): boolean {
    return createdBy != null && createdBy == this.tokenControl?.playerId
  }

  /** The tokens on the map this client controls. */
  get ownTokens(): Token[] {
    return (this.map?.tokens ?? []).filter(token => this.controls(token))
  }

  /** The token to see through and follow: the one whose turn it is when it is ours, else the first. */
  get primaryToken(): Token | undefined {
    const own = this.ownTokens
    const turned = this.turned?.tokenId
    return own.find(token => token.id == turned) ?? own[0]
  }

  get turned(): Combatant | null {
    for (let combatant of this.game.combatants || []) {
      if (combatant.id == this.game.combatantId) {
        return combatant
      }
    }

    return null
  }
}
