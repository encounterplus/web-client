import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { AppState, RunMode } from 'src/app/shared/models/app-state';
import { ScreenInteraction } from 'src/app/shared/models/screen';
import { MeasurementType } from 'src/app/shared/models/measurement';
import { ToolOptions } from 'src/app/shared/models/tool-options';

import { ToolbarComponent, Tool } from './toolbar.component';

describe('ToolbarComponent', () => {
  let component: ToolbarComponent;
  let fixture: ComponentFixture<ToolbarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ ToolbarComponent ],
      imports: [ FormsModule, NgbDropdownModule ],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting()
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ToolbarComponent);
    component = fixture.componentInstance;
    component.state = new AppState();
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should start with the move tool', () => {
    expect(component.activeTool).toBe(Tool.move);
  });

  it('should emit the selected tool', () => {
    const emitted: Array<Tool> = [];
    component.tool.subscribe(tool => emitted.push(tool));
    component.activeToolChanged(Tool.pointer);
    expect(emitted).toEqual([Tool.pointer]);
  });

  describe('drawing tools', () => {

    beforeEach(() => {
      localStorage.removeItem('encounterplus.measurementType');
      component.state.device = null;
    });

    function measureButton(): HTMLElement | null {
      return fixture.nativeElement.querySelector('#measure-tool');
    }

    /**
     * Renders after the state was changed in place: the app is zoneless, so the view is refreshed
     * only when marked, as the app's own change detection marks it.
     */
    function render() {
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();
    }

    it('are offered only while the map is interactive', () => {
      component.state.screen.interaction = ScreenInteraction.none;
      render();
      expect(component.showsDrawingTools).toBeFalse();
      expect(measureButton()).toBeNull();

      component.state.screen.interaction = ScreenInteraction.token;
      render();
      expect(component.showsDrawingTools).toBeTrue();
      expect(measureButton()).not.toBeNull();
    });

    it('are never offered on a display', () => {
      component.state.screen.interaction = ScreenInteraction.all;
      component.state.runMode = RunMode.tv;
      expect(component.showsDrawingTools).toBeFalse();

      component.state.runMode = RunMode.normal;
      component.state.device = 'table';
      expect(component.showsDrawingTools).toBeFalse();
    });

    it('takes up the measure tool, and remembers how it counts', () => {
      component.state.screen.interaction = ScreenInteraction.token;
      const emitted: Array<Tool> = [];
      component.tool.subscribe(tool => emitted.push(tool));

      expect(component.measurementType).toBe(MeasurementType.grid);
      component.chooseMeasurementType(MeasurementType.precise);
      expect(component.activeTool).toBe(Tool.measure);
      expect(ToolOptions.measurementType).toBe(MeasurementType.precise);
      expect(component.measurementType).toBe(MeasurementType.precise);

      // choosing again while it is the tool emits nothing new
      component.chooseMeasurementType(MeasurementType.grid);
      expect(emitted).toEqual([Tool.measure]);
    });

    it('fall back to moving when the map stops being interactive', () => {
      component.state.screen.interaction = ScreenInteraction.token;
      component.selectTool(Tool.measure);
      const emitted: Array<Tool> = [];
      component.tool.subscribe(tool => emitted.push(tool));

      component.state.screen.interaction = ScreenInteraction.none;
      render();
      expect(component.activeTool).toBe(Tool.move);
      expect(emitted).toEqual([Tool.move]);
    });
  });
});
