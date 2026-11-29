import * as PIXI from 'pixi.js';
import { Combatant } from 'src/app/shared/models/combatant';
import { GridType, Map, MapLayer } from 'src/app/shared/models/map';
import { Layer } from './layers/layer';
import { GridLayer } from './layers/grid-layer';
import { BackgroundLayer } from './layers/background-layer';
import { TokensLayer } from './layers/tokens-layer';
import { Grid, GridInterface } from './models/grid';
import { LightsLayer } from './layers/lights-layer';
import { DataService } from 'src/app/shared/services/data.service';
import { AppState } from 'src/app/shared/models/app-state';
import { TokenView, ControlState } from './views/token-view';
import { TilesLayer } from './layers/tiles-layer';
import { AreaEffectsLayer } from './layers/area-effects-layer';
import { AreaEffectView } from './views/area-effect-view';
import { TileView } from './views/tile-view';
import { tileLayer } from 'src/app/shared/models/tile';
import { AurasLayer } from './layers/auras-layer';
import { EffectsLayer } from './layers/effects-layer';
import { DrawingsLayer } from './layers/drawings-layer';
import { MarkersLayer } from './layers/markers-layer';
import { MarkerView } from './views/marker-view';
import { Tool } from '../toolbar/toolbar.component';
import { Pointer } from 'src/app/shared/models/pointer';
import { WSEventName } from 'src/app/shared/models/wsevent';
import { v4 as uuidv4 } from 'uuid';
import { Role } from 'src/app/shared/models/token';
import { SquareGrid } from './models/square-grid';
import { HexGrid } from './models/hex-grid';
import { ProgramManager, Utils } from 'src/app/shared/utils';
import { VisionLayer } from './layers/vision-layer';
import { MeasurementsLayer } from './layers/measurements-layer';
import { MeasurementView } from './views/measurement-view';
import { PathsLayer } from './layers/paths-layer';
import { View } from './views/view';
import { AssetVideo } from 'src/app/shared/models/asset';
import { MeasureTool } from './tools/measure-tool';
import { AreaEffectTool } from './tools/area-effect-tool';
import { DrawingTool, MapObjectKind, MapToolHost } from './tools/map-tool';
import { ToolOptions } from 'src/app/shared/models/tool-options';
import type { Viewport } from 'pixi-viewport';

export class MapContainer extends Layer implements MapToolHost {

  mapLayer: Layer
  mapTexture!: PIXI.RenderTexture

  backgroundLayer: BackgroundLayer
  gridLayer: GridLayer
  pathsLayer: PathsLayer
  canvasLayer!: Layer
  areaEffectsLayer: AreaEffectsLayer
  monstersLayer: TokensLayer
  playersLayer: TokensLayer

  topLayer: TilesLayer
  middleLayer: TilesLayer
  bottomLayer: TilesLayer

  aurasLayer: AurasLayer
  visionLayer: VisionLayer

  lightsLayer: LightsLayer
  effectsLayer: EffectsLayer
  drawingsLayer: DrawingsLayer
  markersLayer: MarkersLayer
  measurementsLayer: MeasurementsLayer
  /** What a drawing tool is drawing, above everything placed. */
  toolLayer: Layer

  overlaySprite: PIXI.Sprite

  // data
  map: Map | undefined;
  state!: AppState;
  grid: Grid = new SquareGrid()

  dragging: boolean = false
  clicked: boolean = false
  dragTarget?: View

  activePointer: Pointer | null = null
  activeTool: Tool = Tool.move
  measureTool: MeasureTool
  areaEffectTool: AreaEffectTool

  /** Screen pixels per map pixel, the viewport's scale: set by the map component as it zooms. */
  zoom = 1

  /**
   * A press with the move tool on the map itself: `tool` when it is dragging a selected object,
   * else undecided until release — a tap selects, a drag pans. `screen` is where it was on screen,
   * since a pan keeps the map point under the pointer.
   */
  private movePress?: { screen: PIXI.Point, tool?: MeasureTool | AreaEffectTool }

  /** Shows an error to the user; set by the map component, which has the toasts. */
  onError?: (message: string) => void
  /** Asks the toolbar for another tool; set by the map component. */
  onToolRequested?: (tool: Tool) => void

  turned: TokenView | null = null
  msk: PIXI.Graphics | null = null
  app: PIXI.Application | null = null

  constructor(private dataService: DataService) {
    super();

    // create black overlay
    this.overlaySprite = new PIXI.Sprite(PIXI.Texture.WHITE)
    this.overlaySprite.tint = 0x000000

    this.mapLayer = new Layer()
    this.addChild(this.mapLayer)

    this.backgroundLayer = new BackgroundLayer(this.dataService)
    this.mapLayer.addChild(this.backgroundLayer)
    this.bottomLayer = new TilesLayer(this.dataService)
    this.mapLayer.addChild(this.bottomLayer)
    this.gridLayer = new GridLayer()
    this.mapLayer.addChild(this.gridLayer)
    this.middleLayer = new TilesLayer(this.dataService)
    this.mapLayer.addChild(this.middleLayer)
    this.lightsLayer = new LightsLayer(this.dataService)
    this.addChild(this.lightsLayer)
    this.pathsLayer = new PathsLayer()
    this.addChild(this.pathsLayer)
    this.aurasLayer = new AurasLayer(this.dataService)
    this.addChild(this.aurasLayer)
    this.topLayer = new TilesLayer(this.dataService)
    this.mapLayer.addChild(this.topLayer)
    this.drawingsLayer = new DrawingsLayer(this.dataService)
    this.mapLayer.addChild(this.drawingsLayer)
    this.areaEffectsLayer = new AreaEffectsLayer(this.dataService)
    this.addChild(this.areaEffectsLayer)
    this.measurementsLayer = new MeasurementsLayer(this.dataService)
    this.addChild(this.measurementsLayer)
    this.markersLayer = new MarkersLayer(this.dataService)
    this.addChild(this.markersLayer)
    this.monstersLayer = new TokensLayer(this.dataService)
    this.addChild(this.monstersLayer)
    this.visionLayer = new VisionLayer(this.dataService)
    this.addChild(this.visionLayer)
    this.effectsLayer = new EffectsLayer(this.dataService)
    this.addChild(this.effectsLayer)
    this.playersLayer = new TokensLayer(this.dataService)
    this.addChild(this.playersLayer)
    this.toolLayer = new Layer()
    this.addChild(this.toolLayer)
    this.measureTool = new MeasureTool(this)
    this.areaEffectTool = new AreaEffectTool(this)

    this.addChild(this.overlaySprite)

    // presses on the map itself reach the container with every tool: the move tool selects and
    // drags what this client placed, after the tokens, which get their presses first
    this.eventMode = 'static'

    this
      .on('pointerup', this.onPointerUp)
      .on('pointerupoutside', this.onPointerUp)
      .on('pointercancel', this.onPointerCancel)
      .on('pointerdown', this.onPointerDown)
      // .on('pointermove', this.onPointerMove)
  }

  setActiveTool(tool: Tool) {
    console.debug(`changing active tool ${tool}`)

    if (tool != this.activeTool) {
      this.endToolGesture()
      this.movePress = undefined
      this.measureTool.deselect()
      this.areaEffectTool.deselect()
    }
    this.activeTool = tool
    // every tool but moving takes presses on the map itself, never on what is on it
    this.interactiveChildren = this.activeTool == Tool.move
  }

  /**
   * Takes the viewport's zoom: what is drawn over measurements and area effects — handles, labels,
   * delete buttons — stays one size on screen, as in the app.
   */
  setZoom(zoom: number) {
    if (!(zoom > 0) || zoom == this.zoom) {
      return
    }
    this.zoom = zoom
    this.measurementsLayer.applyZoom(zoom)
    this.areaEffectsLayer.applyZoom(zoom)
  }

  /** The tool holding a selection, whatever the active tool: one object is selected at most. */
  get selectingTool(): DrawingTool | null {
    return [this.measureTool, this.areaEffectTool].find(tool => tool.selectedId != null) ?? null
  }

  /** The tool that places things by dragging, when one is active. */
  get drawingTool(): DrawingTool | null {
    switch (this.activeTool) {
      case Tool.measure:
        return this.measureTool
      case Tool.areaEffect:
        return this.areaEffectTool
      default:
        return null
    }
  }

  /** Whether a drawing tool snaps for this pointer event: the toolbar's switch, flipped while Alt is held. */
  private snaps(event: { altKey?: boolean }): boolean {
    return ToolOptions.snaps != (event.altKey ?? false)
  }

  // MARK: MapToolHost

  change(name: WSEventName, data: any): Promise<any> {
    return this.dataService.change(name, data)
  }

  async redrawPlaced(kind: MapObjectKind) {
    const layer = kind == 'measurement' ? this.measurementsLayer : this.areaEffectsLayer
    layer.update()
    await layer.draw()
  }

  showPlaced(kind: MapObjectKind, selectedId: string | undefined, editingId: string | undefined) {
    const layer = kind == 'measurement' ? this.measurementsLayer : this.areaEffectsLayer
    layer.showSelection(selectedId, editingId)
  }

  showError(message: string) {
    this.onError?.(message)
  }

  requestTool(tool: Tool) {
    this.onToolRequested?.(tool)
  }

  /** The viewport holding the map, whose dragging a tool pauses while it draws. */
  private get viewport(): Viewport | null {
    const parent = this.parent as Viewport | null
    return parent?.plugins ? parent : null
  }

  /** Starts a drawing tool's gesture: pointer moves come here, and the map stops panning. */
  private beginToolGesture() {
    this.dragging = true
    this.on('pointermove', this.onPointerMove)
    this.viewport?.plugins.pause('drag')
  }

  private endToolGesture() {
    if (!this.dragging) {
      return
    }
    this.dragging = false
    this.off('pointermove', this.onPointerMove)
    this.viewport?.plugins.resume('drag')
  }

  update(state: AppState) {
    this.state = state

    console.debug("updating map")
    if (this.map?.id != this.state.map?.id) {
      // a draft or a selection on the map before belongs to no map now
      this.measureTool.deselect()
      this.areaEffectTool.deselect()
    }
    this.map = this.state.map

    if (this.map == null) {
      return
    }

    this.backgroundLayer.update(this.map)


    // if (this.map.video) {
    //     this.backgroundLayer.once('videoloaded', () => this.draw());
    // }

    // create grid
    if (this.map.gridType == GridType.square) {
      this.grid = new SquareGrid()
    } else {
      this.grid = new HexGrid()
    }

    this.grid.update(this.map)
    this.gridLayer.update(this.grid)

    this.pathsLayer.grid = this.grid

    this.visionLayer.grid = this.grid
    this.visionLayer.app = this.app
    this.visionLayer.update()
    this.visionLayer.fogLoaded = false

    this.lightsLayer.grid = this.grid
    this.lightsLayer.update()

    this.monstersLayer.grid = this.grid
    this.playersLayer.grid = this.grid
    this.updateTokens()

    this.areaEffectsLayer.update();
    this.areaEffectsLayer.grid = this.grid;

    this.drawingsLayer.update();

    this.effectsLayer.grid = this.grid

    this.markersLayer.grid = this.grid;
    this.markersLayer.update();

    this.measurementsLayer.grid = this.grid
    this.measurementsLayer.update()

    this.updateTiles()
  }

  updateTiles() {
    const map = this.state.map
    if (map == null) {
      return
    }

    this.bottomLayer.tiles = map.tiles.filter(tile => tileLayer(tile) == MapLayer.map);
    this.middleLayer.tiles = map.tiles.filter(tile => tileLayer(tile) == MapLayer.object);
    this.topLayer.tiles = map.tiles.filter(tile => tileLayer(tile) == MapLayer.token);
  }

  updateTokens() {
    const map = this.state.map
    if (map == null) {
      return
    }

    this.monstersLayer.tokens = map.tokens.filter(token => !(token.role == Role.friendly && token.vision && token.vision?.enabled))
    this.playersLayer.tokens = map.tokens.filter(token => token.role == Role.friendly && token.vision && token.vision?.enabled)
  }

  updateTurned(combatant: Combatant | null) {
    if (this.turned != null) {
      this.turned.turned = false;
      this.turned.updateLabel();
      this.turned.updateInteraction();
    }

    if (combatant == null || combatant.tokenId == null) {
      return
    }

    this.turned = this.tokenViewById(combatant.tokenId);
    if (this.turned != null) {
      this.turned.turned = true
      this.turned.updateLabel();
      this.turned.updateInteraction();
    }
  }

  updateInteraction() {
    // console.log(`updating interaction`);

    for (let view of this.playersLayer.views) {
      view.updateInteraction();
    }

    for (let view of this.monstersLayer.views) {
      view.updateInteraction();
    }
  }

  resetPaths() {
    for (let view of this.playersLayer.views) {
      view.token.path = undefined
      view.pathView.clear()
      view.updateElevation()
    }

    for (let view of this.monstersLayer.views) {
      view.token.path = undefined
      view.pathView.clear()
      view.updateElevation()
    }
  }

  async drawTiles() {
    this.bottomLayer.size = this.size
    await this.bottomLayer.draw()

    this.middleLayer.size = this.size
    await this.middleLayer.draw()

    this.topLayer.size = this.size
    await this.topLayer.draw()
  }

  async drawTokens() {
    await this.monstersLayer.draw()
    await this.playersLayer.draw()

    // paths
    this.pathsLayer.tokens = [...this.playersLayer.views, ...this.monstersLayer.views]
    this.pathsLayer.draw()

    // auras: the views are new ones, so the layer holds the aura containers of views now gone
    this.drawAuras()
  }

  drawAuras() {
    this.aurasLayer.size = this.size
    this.aurasLayer.tokens = [...this.playersLayer.views, ...this.monstersLayer.views]
    this.aurasLayer.draw()
  }

  /**
   * Redraws every view showing a video asset, so a change to `Loader.playsVideoAssets` takes
   * effect without reloading the map. Everything else is left alone.
   */
  redrawVideoAssets() {
    for (let layer of [this.bottomLayer, this.middleLayer, this.topLayer]) {
      for (let view of layer.views) {
        if (AssetVideo.isVideo(view.tile.asset)) {
          view.draw()
        }
      }
    }

    for (let view of [...this.playersLayer.views, ...this.monstersLayer.views]) {
      const auraVideo = (view.token.auras || []).some(aura => aura.enabled && AssetVideo.isVideo(aura.asset))
      if (AssetVideo.isVideo(view.token.asset) || auraVideo) {
        view.draw()
      }
    }

    for (let view of this.areaEffectsLayer.views) {
      if (AssetVideo.isVideo(view.areaEffect.asset)) {
        view.draw()
      }
    }
  }

  async draw() {
    console.debug("drawing map container")

    // check for empty map
    if (!this.map) {
      this.hitArea = new PIXI.Rectangle(0, 0, this.w, this.h)
      return this
    }

    // preload shaders
    if (ProgramManager.cached.size == 0) {
      await ProgramManager.preload()
    }

    // main background layer
    await this.backgroundLayer.draw()
    // this.backgroundLayer.visible = false

    // update size
    this.w = this.backgroundLayer.w
    this.h = this.backgroundLayer.h

    // update overlay sprite to hide stuff during asset loading
    this.overlaySprite.width = this.w
    this.overlaySprite.height = this.h
    this.overlaySprite.visible = true

    // cleanup otherwise msk will leak memory
    if (this.msk) {
      this.msk.destroy();
      this.msk = null;
    }

    // create new mask
    this.msk = new PIXI.Graphics();
    this.msk.rect(0, 0, this.w, this.h).fill(0xffffff)

    // apply mask
    this.addChild(this.msk)
    this.mask = this.msk

    // map layer
    this.mapLayer.size = this.size

    if (this.mapTexture == null || this.mapTexture.width != this.w || this.mapTexture.height != this.h) {
      this.mapTexture = PIXI.RenderTexture.create({ width: this.w, height: this.h })
      this.visionLayer.mapTexture = this.mapTexture
    }

    // tiles
    await this.drawTiles()

    // grid
    this.gridLayer.size = this.size
    this.gridLayer.draw()

    // render to texture
    this.app?.renderer.render({ container: this.mapLayer, target: this.mapTexture, clear: true })

    // vision
    this.visionLayer.size = this.size
    this.visionLayer.draw()

    // lights
    this.lightsLayer.size = this.size
    this.lightsLayer.draw()

    this.drawingsLayer.size = this.size
    this.drawingsLayer.draw()

    // hide overlay
    this.overlaySprite.visible = false

    // tokens
    this.monstersLayer.size = this.size
    this.playersLayer.size = this.size
    await this.drawTokens()

    // auras
    this.drawAuras()

    this.areaEffectsLayer.size = this.size
    this.areaEffectsLayer.draw()

    this.markersLayer.size = this.size
    this.markersLayer.draw()

    this.measurementsLayer.size = this.size
    this.measurementsLayer.draw()

    this.effectsLayer.size = this.size
    this.effectsLayer.draw()

    this.hitArea = new PIXI.Rectangle(0, 0, this.w, this.h)
    return this;
  }

  tokenViewById(id: string): TokenView | null {
    for (let view of this.playersLayer.views) {
      if (view.token.id == id) {
        return view
      }
    }

    for (let view of this.monstersLayer.views) {
      if (view.token.id == id) {
        return view
      }
    }

    return null
  }

  tokenViewByTrackingId(id: number): TokenView | null {
    for (let view of this.playersLayer.views) {
      if (view.token.trackingId == id) {
        return view
      }
    }

    for (let view of this.monstersLayer.views) {
      if (view.token.trackingId == id) {
        return view
      }
    }

    return null
  }

  areaEffectViewById(id: string): AreaEffectView | null {
    for (let view of this.areaEffectsLayer.views) {
      if (view.areaEffect.id == id) {
        return view
      }
    }
    return null
  }

  measurementViewById(id: string): MeasurementView | null {
    for (let view of this.measurementsLayer.views) {
      if (view.measurement.id == id) {
        return view
      }
    }
    return null
  }

  tileViewById(id: string): TileView | null {
    for (let view of this.topLayer.views) {
      if (view.tile.id == id) {
        return view
      }
    }
    for (let view of this.middleLayer.views) {
      if (view.tile.id == id) {
        return view
      }
    }

    for (let view of this.bottomLayer.views) {
      if (view.tile.id == id) {
        return view
      }
    }
    return null
  }

  markerViewById(id: string): MarkerView | null {
    for (let view of this.markersLayer.views) {
      if (view.marker.id == id) {
        return view
      }
    }
    return null
  }

  onPointerUp(event: any) {
    if (this.activeTool == Tool.move) {
      this.endMovePress(event)
      return
    }

    const tool = this.drawingTool
    if (tool) {
      // the gesture ends whether or not a draft was being drawn: the map pans again
      event.stopPropagation();
      this.endToolGesture()
      tool.end(event.getLocalPosition(this), this.snaps(event))
      return
    }

    this.dragging = false;
    this.off('pointermove', this.onPointerMove)

    if (this.activePointer) {
      event.stopPropagation();
      const newPosition = event.data.getLocalPosition(this.parent);

      this.activePointer.x = newPosition.x | 0;
      this.activePointer.y = newPosition.y | 0;
      this.activePointer.state = ControlState.end;

      // send event
      this.dataService.send({ name: WSEventName.pointerUpdated, data: this.activePointer });

      // remove pointer
      this.activePointer = null;
    }
  }

  /**
   * A press the browser took over — a system gesture, a pinch — so no release comes: whatever it
   * was drawing or dragging is dropped, and the map pans again.
   */
  onPointerCancel(event: any) {
    const tool = this.drawingTool ?? this.movePress?.tool
    this.movePress = undefined
    this.endToolGesture()
    tool?.cancel()

    if (this.activePointer) {
      this.activePointer.state = ControlState.end
      this.dataService.send({ name: WSEventName.pointerUpdated, data: this.activePointer })
      this.activePointer = null
    }
    this.dragging = false
    this.off('pointermove', this.onPointerMove)
  }

  onPointerDown(event: any) {
    if (this.activeTool == Tool.move) {
      this.beginMovePress(event)
      return
    }

    const tool = this.drawingTool
    if (tool) {
      event.stopPropagation();
      this.beginToolGesture()
      tool.begin(event.getLocalPosition(this), this.snaps(event))
      return
    }

    // notice: shift key no longer works, as the container event mode is passive by default
    if (event.data.originalEvent.shiftKey || this.activeTool == Tool.pointer) {
      event.stopPropagation();
      this.dragging = true;
      this.on('pointermove', this.onPointerMove)

      const newPosition = event.data.getLocalPosition(this.parent);

      // check if active pointer is present
      if (this.activePointer) {
        // send event
        this.activePointer.state = ControlState.end;
        this.dataService.send({ name: WSEventName.pointerUpdated, data: this.activePointer });
      }

      this.activePointer = {
        id: uuidv4(),
        x: newPosition.x | 0,
        y: newPosition.y | 0,
        color: this.state.userColor,
        source: localStorage.getItem("userName") ?? "",
        state: ControlState.start,
      };

      // send event
      this.dataService.send({ name: WSEventName.pointerUpdated, data: this.activePointer });
      return
    }
  }

  onPointerMove(event: any) {
    const tool = this.drawingTool ?? this.movePress?.tool
    if (tool?.isDrawing) {
      event.stopPropagation();
      tool.move(event.getLocalPosition(this), this.snaps(event))
      return
    }

    if (this.dragging && this.activePointer) {
      event.stopPropagation();

      const newPosition = event.data.getLocalPosition(this.parent);

      // out of bounds
      if (newPosition.x < 0 || newPosition.x > this.w * (this.map?.scale ?? 1) || newPosition.y < 0 || newPosition.y > this.h * (this.map?.scale ?? 1)) {
        this.activePointer.state = ControlState.end;
        // send event
        this.dataService.send({ name: WSEventName.pointerUpdated, data: this.activePointer });
        this.activePointer = null;
        return;
      }

      this.activePointer.x = newPosition.x | 0;
      this.activePointer.y = newPosition.y | 0;
      this.activePointer.state = ControlState.control;

      // send event
      this.dataService.send({ name: WSEventName.pointerUpdated, data: this.activePointer });
    }
  }

  // MARK: The move tool

  /**
   * A press with the move tool, as in the app: on the selected object it drags it (or deletes it
   * by its delete button); anywhere else it is left to pan the map, and decided on release. Presses
   * on tokens are theirs.
   */
  private beginMovePress(event: any) {
    if (event.target !== this) {
      return
    }
    this.movePress = { screen: new PIXI.Point(event.global.x, event.global.y) }
    const point = event.getLocalPosition(this)
    const tool = [this.measureTool, this.areaEffectTool].find(tool => tool.selectedId != null)
    if (tool?.beginOnSelected(point)) {
      event.stopPropagation()
      if (tool.isDrawing) {
        this.movePress.tool = tool
        this.beginToolGesture()
      }
    }
  }

  /**
   * Ends a move-tool press: a drag of the selected object is sent; a tap selects the object under
   * it — measurements first, drawn above area effects — or clears the selection; a pan changes
   * nothing.
   */
  private endMovePress(event: any) {
    const press = this.movePress
    this.movePress = undefined
    if (!press) {
      return
    }
    const point = event.getLocalPosition(this)
    if (press.tool) {
      event.stopPropagation()
      this.endToolGesture()
      press.tool.end(point, this.snaps(event))
      return
    }
    const moved = Math.hypot(event.global.x - press.screen.x, event.global.y - press.screen.y)
    if (moved > MapContainer.tapSlop) {
      return
    }
    const measurement = this.measureTool.objectAt(point)
    const effect = measurement ? null : this.areaEffectTool.objectAt(point)
    this.measureTool.selectObject(measurement?.id)
    this.areaEffectTool.selectObject(effect?.id)
  }

  /** How far a press may move on screen and still be a tap, in pixels. */
  static readonly tapSlop = 6

  // onTokenMove(event: any) {
  //    console.debug(`token move`)
  // }
}
