import { Layer } from './layer';
import { Grid } from '../models/grid';
import { DataService } from 'src/app/shared/services/data.service';
import { Measurement } from 'src/app/shared/models/measurement';
import { MeasurementView } from '../views/measurement-view';

export class MeasurementsLayer extends Layer {

    measurements: Array<Measurement> = [];
    views: Array<MeasurementView> = [];
    grid!: Grid;

    /** Screen pixels per map pixel, for the views' handles and labels. */
    zoom = 1

    /** The measurement the measure tool has selected, kept across redraws. */
    selectedId?: string
    /** The measurement being dragged, hidden while its draft stands in. */
    editingId?: string

    constructor(private dataService: DataService) {
        super();
    }

    update() {
        this.measurements = this.dataService.state.map?.measurements || [];
    }

    async draw() {
        this.clear();

        // creaetures
        for (let model of this.measurements) {
            let view = new MeasurementView(model, this.grid);
            view.zoom = this.zoom;
            view.selected = model.id == this.selectedId;
            view.editing = model.id == this.editingId;
            this.addChild(view);
            view.draw();

            this.views.push(view);
        }

        return this;
    }

    /** Takes a new zoom, for the views' handles and labels. */
    applyZoom(zoom: number) {
        this.zoom = zoom
        for (const view of this.views) {
            view.applyZoom(zoom)
        }
    }

    /** Shows which measurement is selected and which is being dragged, without drawing again. */
    showSelection(selectedId: string | undefined, editingId: string | undefined) {
        this.selectedId = selectedId
        this.editingId = editingId
        for (const view of this.views) {
            view.selected = view.measurement.id == selectedId
            view.editing = view.measurement.id == editingId
            view.applySelection()
        }
    }

    clear() {
        // each view holds a text texture, which removing alone would leak on every redraw
        for (const view of this.views) {
            view.destroy({ children: true })
        }
        this.views = []
        this.removeChildren();
    }
}