import { Layer } from './layer';
import { Grid } from '../models/grid';
import { DataService } from 'src/app/shared/services/data.service';
import { AreaEffect } from 'src/app/shared/models/area-effect';
import { AreaEffectView } from '../views/area-effect-view';

export class AreaEffectsLayer extends Layer {

    areaEffects: Array<AreaEffect> = [];
    views: Array<AreaEffectView> = [];
    grid!: Grid;

    /** Screen pixels per map pixel, for the views' handles and labels. */
    zoom = 1

    /** The area effect the area effect tool has selected, kept across redraws. */
    selectedId?: string
    /** The area effect being dragged, hidden while its draft stands in. */
    editingId?: string

    constructor(private dataService: DataService) {
        super();
    }

    update() {
        this.areaEffects = this.dataService.state.map?.areaEffects || [];
    }

    async draw() {
        this.clear();

        // creaetures
        for (let areaEffect of this.areaEffects) {
            let view = new AreaEffectView(areaEffect, this.grid);
            view.zoom = this.zoom;
            view.selected = areaEffect.id == this.selectedId;
            view.editing = areaEffect.id == this.editingId;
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

    /** Shows which area effect is selected and which is being dragged, without drawing again. */
    showSelection(selectedId: string | undefined, editingId: string | undefined) {
        this.selectedId = selectedId
        this.editingId = editingId
        for (const view of this.views) {
            view.selected = view.areaEffect.id == selectedId
            view.editing = view.areaEffect.id == editingId
            view.applySelection()
        }
    }

    clear() {
        this.views.forEach(view => view.dispose())
        this.views = []
        this.removeChildren();
    }
}