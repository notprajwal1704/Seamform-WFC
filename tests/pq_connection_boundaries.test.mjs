import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solidifyGraph, optimizeFaceLoopsToPQ, applyCatmullClarkToPQStrips,
    applyLongitudinalOnlySubdivisionToPQStrips, applyRingOnlySubdivisionToPQStrips
} from '../app/core/pq_solidifier.mjs';

const build = (pqOptimization = false, capLeafEnds = false) => solidifyGraph(
    [[0, 0, 0.25], [0, 0, 0], [0.2, 0, -0.25], [-0.05, 0, -0.25]],
    [[0, 1], [1, 2], [1, 3]],
    { radius: 0.03, nSides: 8, pqOptimization, capLeafEnds }
);
const point = v => [v.x, v.y, v.z];

for (const axis of ['x', 'y', 'z']) for (const sign of [-1, 1]) {
    test(`inclined connection extends flush to ${sign} ${axis} box face`, () => {
        const end = { x: 0.1, y: 0.08, z: 0.05 };
        end[axis] = sign * 0.4;
        const solid = solidifyGraph([[0, 0, 0], [end.x, end.y, end.z]], [[0, 1]], {
            radius: 0.03, nSides: 8, capLeafEnds: true, pqOptimization: true,
            connectionBounds: { min: { x: -0.5, y: -0.5, z: -0.5 }, max: { x: 0.5, y: 0.5, z: 0.5 } }
        });
        const rim = solid.fixedVertexIndices.filter(i => solid.vertices[i][axis] * sign > 0.3);
        assert.equal(rim.length, 8);
        for (const i of rim) assert.equal(solid.vertices[i][axis], sign * 0.5);
        applyCatmullClarkToPQStrips(solid, 1, true);
        for (const i of rim) assert.equal(solid.vertices[i][axis], sign * 0.5);
        assert.equal(solid.verification.isWatertight, true);
    });
}

for (const capped of [false, true]) {
    test(`PQ retains connection rims (caps ${capped})`, () => {
        const before = build(false, capped);
        const after = build(true, capped);
        assert.ok(before.fixedVertexIndices.length >= 24);
        for (const i of before.fixedVertexIndices) assert.deepEqual(point(after.vertices[i]), point(before.vertices[i]));
        const rim = after.fixedVertexIndices.map(i => [i, point(after.vertices[i])]);
        optimizeFaceLoopsToPQ(after, 96);
        for (const [i, p] of rim) assert.deepEqual(point(after.vertices[i]), p);
    });
}

for (const subdivide of [applyCatmullClarkToPQStrips, applyLongitudinalOnlySubdivisionToPQStrips, applyRingOnlySubdivisionToPQStrips]) {
    test(`${subdivide.name} retains rims over repeated subdivision and PQ`, () => {
        const solid = build();
        const original = solid.fixedVertexIndices.map(i => [i, point(solid.vertices[i])]);
        subdivide(solid, 1, true);
        const first = solid.fixedVertexIndices.map(i => [i, point(solid.vertices[i])]);
        assert.ok(first.length >= original.length);
        subdivide(solid, 1, true);
        for (const [i, p] of [...original, ...first]) assert.deepEqual(point(solid.vertices[i]), p);
        assert.ok(solid.vertices.every(v => Number.isFinite(v.x + v.y + v.z)));
        assert.equal(solid.verification.isValid, true);
    });
}
