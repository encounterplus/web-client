import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { AppState, RunMode } from 'src/app/shared/models/app-state';
import { ScreenInteraction } from 'src/app/shared/models/screen';
import { MeasurementType } from 'src/app/shared/models/measurement';
import { ToolOptions } from 'src/app/shared/models/tool-options';
import { AreaEffectShape } from 'src/app/shared/models/area-effect';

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
      localStorage.removeItem('encounterplus.areaEffectShape');
      localStorage.removeItem('encounterplus.snapToGrid');
      localStorage.removeItem('encounterplus.keepMeasurements');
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

    it('takes up the area effect tool in the shape chosen', () => {
      component.state.screen.interaction = ScreenInteraction.token;
      render();
      expect(fixture.nativeElement.querySelector('#area-effect-tool')).not.toBeNull();
      expect(component.areaEffectShapes.map(shape => shape.value)).not.toContain(AreaEffectShape.cylinder);

      expect(component.areaEffectShape).toBe(AreaEffectShape.sphere);
      component.chooseAreaEffectShape(AreaEffectShape.cone);
      expect(component.activeTool).toBe(Tool.areaEffect);
      expect(ToolOptions.areaEffectShape).toBe(AreaEffectShape.cone);
    });

    it('turn snapping on and off from either tool’s menu, one setting for both', () => {
      component.state.screen.interaction = ScreenInteraction.token;
      render();
      const item = (id: string): HTMLElement => fixture.nativeElement.querySelector(id);
      expect(component.snaps).toBeTrue();
      expect(item('#measure-snap').getAttribute('aria-checked')).toBe('true');
      expect(item('#measure-snap').querySelector('.fa-check')).not.toBeNull();

      item('#measure-snap').click();
      render();
      expect(ToolOptions.snaps).toBeFalse();
      // the other menu says so too
      expect(item('#area-effect-snap').getAttribute('aria-checked')).toBe('false');
      expect(item('#area-effect-snap').querySelector('.fa-check')).toBeNull();

      item('#area-effect-snap').click();
      render();
      expect(ToolOptions.snaps).toBeTrue();
      // the active tool stays as it was, and no toolbar button is left for it
      expect(component.activeTool).toBe(Tool.move);
      expect(fixture.nativeElement.querySelector('#snap-toggle')).toBeNull();
    });

    it('keep measurements on the map unless turned off in the measure menu, below snapping', () => {
      component.state.screen.interaction = ScreenInteraction.token;
      render();
      const item = (id: string): HTMLElement => fixture.nativeElement.querySelector(id);
      expect(component.keepsMeasurements).toBeTrue();
      expect(item('#measure-keep').getAttribute('aria-checked')).toBe('true');
      expect(item('#measure-keep').querySelector('.fa-check')).not.toBeNull();
      expect(item('#measure-snap').nextElementSibling).toBe(item('#measure-keep'));
      // the area effect menu has no such option
      expect(item('#area-effect-keep')).toBeNull();

      item('#measure-keep').click();
      render();
      expect(ToolOptions.keepsMeasurements).toBeFalse();
      expect(item('#measure-keep').getAttribute('aria-checked')).toBe('false');
      expect(item('#measure-keep').querySelector('.fa-check')).toBeNull();
      expect(item('#measure-tool').title).toContain('temporary');

      item('#measure-keep').click();
      expect(ToolOptions.keepsMeasurements).toBeTrue();
    });

    it('take the tool up on the first tap and open its menu on the next, as the app does', () => {
      component.state.screen.interaction = ScreenInteraction.token;
      render();
      const button: HTMLElement = fixture.nativeElement.querySelector('#measure-tool');
      const menuShown = () => fixture.nativeElement.querySelector('.dropdown-menu.show') != null;

      button.click();
      render();
      expect(component.activeTool).toBe(Tool.measure);
      expect(menuShown()).toBeFalse();

      button.click();
      render();
      expect(component.activeTool).toBe(Tool.measure);
      expect(menuShown()).toBeTrue();

      // another tool takes over, its menu closed
      (fixture.nativeElement.querySelector('#area-effect-tool') as HTMLElement).click();
      render();
      expect(component.activeTool).toBe(Tool.areaEffect);
      expect(menuShown()).toBeFalse();
    });

    it('show the shape the area effect tool places on its button', () => {
      component.state.screen.interaction = ScreenInteraction.token;
      render();
      const shape = () => fixture.nativeElement.querySelector('#area-effect-tool svg')?.getAttribute('data-shape');
      expect(shape()).toBe(AreaEffectShape.sphere);

      component.chooseAreaEffectShape(AreaEffectShape.cone);
      render();
      expect(shape()).toBe(AreaEffectShape.cone);
      expect(fixture.nativeElement.querySelector('#area-effect-tool').title).toContain('Cone');
    });

    it('fall back to moving from the area effect tool too', () => {
      component.state.screen.interaction = ScreenInteraction.all;
      component.selectTool(Tool.areaEffect);
      component.state.screen.interaction = ScreenInteraction.none;
      render();
      expect(component.activeTool).toBe(Tool.move);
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
