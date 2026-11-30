import { appState, CORE } from './state/workbench_state.js';

export function snapshotTiles() {
    return appState.TILES.flatMap(tile => {
        if (tile.id === CORE.TILE_NULL) return [{
            id: 'void', name: tile.name, color: tile.hex, enabled: tile.enabled,
            weight: tile.weight, sockets: ['0', '0', '0', '0', '0', '0']
        }];
        const faces = tile.quads?.length ? tile.quads
            : tile.previewQuads?.length ? tile.previewQuads
            : tile.graph?.edges?.length ? CORE.buildQuadsFromGraph(tile.graph) : [];
        if (!faces.length) return [];

        const positions = [];
        const indices = [];
        const min = [Infinity, Infinity, Infinity];
        const max = [-Infinity, -Infinity, -Infinity];
        for (const [a, b, c, d] of faces) {
            const start = positions.length / 3;
            const points = [a, b, c];
            if (d && c.some((value, axis) => value !== d[axis])) points.push(d);
            for (const [x, y, z] of points) {
                // Convert Seamform's Z-up tile coordinates to WFC Studio's Y-up coordinates.
                const point = [x, z, -y];
                positions.push(...point);
                point.forEach((value, axis) => {
                    min[axis] = Math.min(min[axis], value);
                    max[axis] = Math.max(max[axis], value);
                });
            }
            indices.push(start, start + 1, start + 2);
            if (points.length === 4) indices.push(start, start + 2, start + 3);
        }

        const originalSize = max.map((value, axis) => value - min[axis]);
        const span = Math.max(...originalSize);
        if (!Number.isFinite(span) || span <= 0) return [];
        const faceOrder = [0, 1, 4, 5, 3, 2];
        return [{
            id: 'seamform_' + tile.key,
            name: tile.name,
            color: tile.hex,
            enabled: tile.enabled,
            weight: tile.weight,
            sockets: faceOrder.map(face => tile.sockets[face] ? 'A' : '0'),
            span,
            geometry: { positions, indices, originalSize }
        }];
    });
}
