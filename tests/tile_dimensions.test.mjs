import { test } from 'node:test';
import assert from 'node:assert/strict';
import { centerPhysicalGeometry, tileGeometryScale } from '../app/core/tile_dimensions.mjs';
import { buildWeldedGraphFromVoxels } from '../app/core/wfc_graph.mjs';

test('reference box positions imported geometry without changing its size or offset within the box', () => {
    const source = [[10.1, 20.2, 30], [10.4, 20.2, 30.5]];
    const original = structuredClone(source);
    const reference = { min: [10, 20, 30], max: [10.5, 20.5, 30.5] };
    const local = centerPhysicalGeometry(source, reference);
    for (let a = 0; a < 3; a++) {
        assert.equal(local[1][a] - local[0][a], source[1][a] - source[0][a]);
        assert.equal(local[0][a] + (reference.max[a] - reference.min[a]) / 2, source[0][a] - reference.min[a]);
    }
    assert.deepEqual(source, original);
});

test('imported geometry and reference box scale uniformly as voxel size changes', () => {
    const tile = { preserveDimensions: true, referenceBoundsM: {min:[0,0,0], max:[0.5,0.5,0.5]}, graph: { vertices: [[-0.25, 0, 0], [0.25, 0, 0]], edges: [[0, 1]] } };
    // Tile zero is the reserved empty tile.
    const voxels = [{ collapsed: true, tile: 1, x: 0, y: 0, z: 0 }];
    for (const size of [0.25, 0.5, 1, 3]) {
        const graph = buildWeldedGraphFromVoxels(voxels, [null, tile], [1, 1, 1], size, { mergeCollinear: false });
        assert.equal(graph.vertices[1][0] - graph.vertices[0][0], size);
        assert.equal(graph.vertices[0][2], size / 2);
        assert.equal(tileGeometryScale(tile, size), size / 0.5);
    }
});

test('built-in and explicitly fitted tiles retain their voxel scaling', () => {
    assert.equal(tileGeometryScale({}, 2), 2);
    assert.equal(tileGeometryScale({preserveDimensions: false}, 0.5), 0.5);
});
