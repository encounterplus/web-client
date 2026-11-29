import { Asset } from './asset';

export enum AreaEffectShape {
    cone = "cone",
    cube = "cube",
    cylinder = "cylinder",
    line = "line",
    square = "square",
    sphere = "sphere"
}

export interface AreaEffect {
    id: string;
    shape: AreaEffectShape;
    color: string;
    x: number;
    y: number;
    zIndex: number;
    opacity: number;
    angle: number;
    radius: number;
    length: number;
    width: number;
    asset?: Asset;
    hidden: boolean;
    /** Whether the GM locked it: players can't change or delete it. */
    locked?: boolean;
    /** The id of the token it comes from, a token on the same map; a player whose token it is may change it. */
    source?: string;
    /** The content it comes from, as an app address such as `/spell/fireball`. */
    reference?: string;
    /** The player who placed it, as their player id; absent for the GM's. Set by the app, never sent. */
    createdBy?: string;
}
