import { Component, OnInit, Input, ElementRef, Output, EventEmitter, ChangeDetectorRef, ChangeDetectionStrategy, DoCheck, QueryList, ViewChildren } from '@angular/core';
import { NgbDropdown } from '@ng-bootstrap/ng-bootstrap';
import { AppState, RunMode } from 'src/app/shared/models/app-state';
import { ScreenInteraction } from 'src/app/shared/models/screen';
import { MeasurementType } from 'src/app/shared/models/measurement';
import { ToolOptions } from 'src/app/shared/models/tool-options';
import { AreaEffectShape } from 'src/app/shared/models/area-effect';
import { placeableShapes } from '../map/models/area-effect-geometry';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { DataService } from 'src/app/shared/services/data.service';

export enum Tool {
  move = "move",
  pointer = "pointer",
  /** Draws a measurement, counted as `ToolOptions.measurementType`. */
  measure = "measure",
  /** Places an area effect, shaped as `ToolOptions.areaEffectShape`. */
  areaEffect = "areaEffect",
}

/** The tools that place things on the map, offered only while the map is interactive. */
const drawingTools = [Tool.measure, Tool.areaEffect]

export enum Panel {
  none = "none",
  messages = "messages",
}

@Component({
    selector: 'app-toolbar',
    templateUrl: './toolbar.component.html',
    styleUrls: ['./toolbar.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ToolbarComponent implements OnInit, DoCheck {

  @Input() 
  public state!: AppState;

  @Input() 
  public unreadMessages = 0;

  @Output()
  public action = new EventEmitter<string>();

  @Output()
  public tool = new EventEmitter<Tool>();

  @Output()
  public panel = new EventEmitter<Panel>();

  get showExit(): boolean {
    return this.state.device != null
  }

  readonly Tool = Tool

  /** The measure tool's choices, in its menu. */
  readonly measurementTypes = [
    { value: MeasurementType.grid, label: "Grid" },
    { value: MeasurementType.precise, label: "Precise" },
  ]

  /** The area effect tool's shapes, in its menu. */
  readonly areaEffectShapes = placeableShapes.map(shape => ({ value: shape, label: shape.charAt(0).toUpperCase() + shape.slice(1) }))

  /**
   * Whether the tools that place things on the map are offered: only while the map is
   * interactive for this client — the app refuses anything else — and never on a display (TV, a
   * `device`), which nobody draws on.
   */
  get showsDrawingTools(): boolean {
    return this.state.screen.interaction != ScreenInteraction.none
      && this.state.runMode == RunMode.normal
      && this.state.device == null
  }

  /** How the measure tool counts, as last chosen. */
  get measurementType(): MeasurementType {
    return ToolOptions.measurementType
  }

  /** Whether measurements and area effects snap to the grid. */
  get snaps(): boolean {
    return ToolOptions.snaps
  }

  /** Turns snapping to the grid on or off, for both drawing tools. */
  toggleSnaps() {
    ToolOptions.snaps = !ToolOptions.snaps;
  }

  /** Whether the measure tool keeps its measurements on the map, rather than dropping them on release. */
  get keepsMeasurements(): boolean {
    return ToolOptions.keepsMeasurements
  }

  /** Turns keeping measurements on the map on or off. */
  toggleKeepsMeasurements() {
    ToolOptions.keepsMeasurements = !ToolOptions.keepsMeasurements;
  }

  /** The shape the area effect tool places, as last chosen. */
  get areaEffectShape(): AreaEffectShape {
    return ToolOptions.areaEffectShape
  }

  constructor(private element: ElementRef, private modalService: NgbModal, private dataService: DataService) { }

  activeTool: Tool = Tool.move;

  /** Every menu in the toolbar, closed when another tool is taken up. */
  @ViewChildren(NgbDropdown)
  private menus?: QueryList<NgbDropdown>;

  messages: Boolean = false;
  videoControlsVisible: Boolean = false;
  videoPaused: boolean = false;
  videoMuted: boolean = true;

  activeToolChanged(newTool: Tool) {
    this.tool.emit(newTool);
  }

  /** The measure tool's choice, for its button's title. */
  get measurementTypeLabel(): string {
    return this.measurementTypes.find(type => type.value == this.measurementType)?.label ?? ""
  }

  /** The area effect tool's shape, for its button's title. */
  get areaEffectShapeLabel(): string {
    return this.areaEffectShapes.find(shape => shape.value == this.areaEffectShape)?.label ?? ""
  }

  /**
   * A tap on a tool with a menu, as in the app: it takes the tool up, or — on the tool already in
   * use — opens or closes its menu. Taking a tool up closes every open menu itself: ng-bootstrap
   * closes a menu only on a pointer press outside it, never on a keyboard press of another tool.
   */
  pressTool(tool: Tool, menu: Pick<NgbDropdown, 'toggle' | 'close'>) {
    if (this.activeTool == tool) {
      menu.toggle();
    } else {
      menu.close();
      this.menus?.forEach(open => open.close());
      this.selectTool(tool);
    }
  }

  /** Makes a tool the active one, as picking its radio button does. */
  selectTool(tool: Tool) {
    if (this.activeTool == tool) {
      return
    }
    this.activeTool = tool;
    this.activeToolChanged(tool);
  }

  /** Picks how the measure tool counts, and takes the tool up. */
  chooseMeasurementType(type: MeasurementType) {
    ToolOptions.measurementType = type;
    this.selectTool(Tool.measure);
  }

  /** Picks the shape the area effect tool places, and takes the tool up. */
  chooseAreaEffectShape(shape: AreaEffectShape) {
    ToolOptions.areaEffectShape = shape;
    this.selectTool(Tool.areaEffect);
  }

  /** A drawing tool falls back to moving when the map stops being interactive for this client. */
  ngDoCheck() {
    if (drawingTools.includes(this.activeTool) && this.state && !this.showsDrawingTools) {
      this.selectTool(Tool.move);
    }
  }

  messagesChanged(newValue: boolean) {
    let activePanel =  newValue ? Panel.messages : Panel.none;
    localStorage.setItem("activePanel", activePanel);

    this.panel.emit(activePanel);
  }

  showSettings() {
    this.action.emit("showSettings");
  }

  showAbout() {
    this.action.emit("showAbout");
  }

  reload() {
    this.action.emit("reload");
  }

  exit() {
    this.action.emit("exit");
  }

  videoPauseToggle() {
    this.videoPaused = !this.videoPaused;
    this.dataService.updateVideoPaused(this.videoPaused);
  }

  videoMuteToggle() {
    this.videoMuted = !this.videoMuted;
    this.dataService.updateVideoMuted(this.videoMuted);
  }

  ngOnInit() {
    this.messages = (localStorage.getItem("activePanel") || Panel.none) == Panel.messages;

    this.dataService.videoMuted.subscribe(value => this.videoMuted);
    this.dataService.videoPaused.subscribe(value => this.videoPaused);
  }
}
