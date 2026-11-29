import * as PIXI from 'pixi.js';
import { AppState } from 'src/app/shared/models/app-state';
import { ScreenInteraction } from 'src/app/shared/models/screen';
import { WSEventName } from 'src/app/shared/models/wsevent';
import { Map } from 'src/app/shared/models/map';
import { minimalMap, minimalScreen } from 'src/app/shared/models/testing/fixtures';
import { SquareGrid } from '../../models/square-grid';
import { MapObjectKind, MapToolHost } from '../map-tool';
import type { Tool } from '../../../toolbar/toolbar.component';

/** A signed-in player, p1, on an interactive map holding `map`'s objects. */
export function playerState(map: Partial<Map> = {}): AppState {
  const state = new AppState()
  state.screen = minimalScreen({ interaction: ScreenInteraction.token })
  state.tokenControl = { playerId: 'p1', characterIds: [] }
  state.map = minimalMap(map)
  return state
}

/**
 * A tool host on a 50 px square grid, 5 ft a cell, whose answers the test decides: `answer`
 * settles the change waiting, `refuse` fails it.
 */
export function toolHostStub(state: AppState = playerState()) {
  let settle: { resolve: (value: any) => void, reject: (error: any) => void } | undefined
  const host = {
    toolLayer: new PIXI.Container(),
    grid: Object.assign(new SquareGrid(), { size: 50, scale: 5, units: 'ft' }),
    zoom: 1,
    state,
    sent: [] as { name: WSEventName, data: any }[],
    errors: [] as string[],
    redraws: [] as MapObjectKind[],
    /** The tools asked for, in order. */
    requestedTools: [] as Tool[],
    /** What `showPlaced` was last told. */
    shown: { selectedId: undefined as string | undefined, editingId: undefined as string | undefined },
    change(name: WSEventName, data: any) {
      host.sent.push({ name, data })
      return new Promise((resolve, reject) => { settle = { resolve, reject } })
    },
    async redrawPlaced(kind: MapObjectKind) { host.redraws.push(kind) },
    showPlaced(kind: MapObjectKind, selectedId: string | undefined, editingId: string | undefined) {
      host.shown = { selectedId, editingId }
    },
    showError(message: string) { host.errors.push(message) },
    requestTool(tool: Tool) { host.requestedTools.push(tool) },
    answer(value: any = {}) { settle?.resolve(value) },
    refuse(error: Error) { settle?.reject(error) },
  }
  return host satisfies MapToolHost
}
