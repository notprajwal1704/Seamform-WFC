import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packFabricationSheets } from '../app/core/fabrication_sheet_pack.mjs';

test('sheet size never cuts a panel whose individual quads would fit', () => {
    const bar = {
        edgeIndex: 3,
        bbox2D: [0, 0, 1.2, 0.2],
        quads2D: Array.from({ length: 4 }, (_, i) => [
            [i * 0.3, 0], [(i + 1) * 0.3, 0],
            [(i + 1) * 0.3, 0.2], [i * 0.3, 0.2]
        ]),
        holes2D: [{ x: 0.1, y: 0.1, r: 0.002 }]
    };
    const original = structuredClone(bar);
    const small = packFabricationSheets({ bars: [bar] }, 0.6, 0.9);
    assert.equal(small.bars.length, 0);
    assert.deepEqual(small.oversized, [{ edgeIndex: 3, widthM: 1.2, heightM: 0.2 }]);
    assert.deepEqual(bar, original);
    const large = packFabricationSheets({ bars: [bar] }, 1.5, 0.9);
    assert.equal(large.bars.length, 1);
    assert.equal(large.bars[0].quads2D.length, 4);
    assert.equal(large.bars[0].holes2D.length, 1);
    assert.equal(large.oversized.length, 0);
});
