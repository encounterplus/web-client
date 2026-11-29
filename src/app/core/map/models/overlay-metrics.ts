/**
 * Sizes of what is drawn over measurements and area effects — handles, labels, the delete button —
 * in screen points: they stay one size whatever the zoom, as the app's do. Map sizes are these
 * over the viewport's zoom (screen pixels per map pixel).
 */
export const OverlayMetrics = {
    /** A handle's white disc. */
    handleRadius: 9,
    /** How far from a handle or a line a press still lands on it. */
    hitSlop: 13,
    /** A distance label's text. */
    labelFontSize: 20,
    /** From a measurement's end to the near side of its label, as the app's 30 pt. */
    labelGap: 30,
    /** Room kept around a label, so a line passing it doesn't touch the text. */
    labelPadding: 4,
    /** The delete button's disc. */
    deleteButtonRadius: 14,
    /** From the end it sits beside to the near side of the delete button. */
    deleteButtonGap: 16,
}
