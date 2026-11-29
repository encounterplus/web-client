import { Component, OnInit, Input, ElementRef, Output, EventEmitter, ChangeDetectorRef, ChangeDetectionStrategy, DoCheck } from '@angular/core';
import { AppState, RunMode } from 'src/app/shared/models/app-state';
import { ScreenInteraction } from 'src/app/shared/models/screen';
import { MeasurementType } from 'src/app/shared/models/measurement';
import { ToolOptions } from 'src/app/shared/models/tool-options';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { DataService } from 'src/app/shared/services/data.service';

export enum Tool {
  move = "move",
  pointer = "pointer",
  /** Draws a measurement, counted as `ToolOptions.measurementType`. */
  measure = "measure",
}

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

  constructor(private element: ElementRef, private modalService: NgbModal, private dataService: DataService) { }

  activeTool: Tool = Tool.move;

  messages: Boolean = false;
  videoControlsVisible: Boolean = false;
  videoPaused: boolean = false;
  videoMuted: boolean = true;

  activeToolChanged(newTool: Tool) {
    this.tool.emit(newTool);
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

  /** A drawing tool falls back to moving when the map stops being interactive for this client. */
  ngDoCheck() {
    if (this.activeTool == Tool.measure && this.state && !this.showsDrawingTools) {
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
