export function tileGeometryScale(tile, voxelSize) {
    if (!tile?.preserveDimensions) return voxelSize;
    // Legacy physical-coordinate imports scale with their original reference box.
    const bounds = tile.referenceBoundsM;
    const referenceSize = bounds
        ? Math.max(...bounds.max.map((v, a) => v - bounds.min[a]))
        : (tile.importVoxelSizeM || 1);
    return voxelSize / Math.max(referenceSize, 1e-8);
}

// Input coordinates have already been converted from document units to metres.
// Translate relative to the reference box without altering lengths or proportions.
export function centerPhysicalGeometry(vertices, referenceBounds = null) {
    if (!vertices.length) return [];
    const bounds = referenceBounds || { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    if (!referenceBounds) for (const v of vertices) for (let a = 0; a < 3; a++) {
        bounds.min[a] = Math.min(bounds.min[a], v[a]);
        bounds.max[a] = Math.max(bounds.max[a], v[a]);
    }
    const center = bounds.min.map((v, a) => (v + bounds.max[a]) / 2);
    return vertices.map(v => v.map((value, a) => value - center[a]));
}
