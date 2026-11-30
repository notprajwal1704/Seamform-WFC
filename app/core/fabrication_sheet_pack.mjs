function quadBounds(quad) {
    const xs = quad.map(([x]) => x);
    const ys = quad.map(([, y]) => y);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function splitAlongQuadEdges(bar, fits, holesForSplit) {
    const quads = bar.quads2D;
    const boxes = quads.map(quadBounds);
    // Keep the original part intact if any of its faces cannot fit on its own.
    if (boxes.some(box => !fits(box))) return [bar];
    const neighbours = quads.map(() => new Set());
    const owners = new Map();
    const pointKey = ([x, y]) => Math.round(x * 1e5) + ',' + Math.round(y * 1e5);
    quads.forEach((quad, index) => {
        quad.forEach((point, i) => {
            const a = pointKey(point), b = pointKey(quad[(i + 1) % quad.length]);
            if (a === b) return;
            const key = a < b ? a + '|' + b : b + '|' + a;
            const other = owners.get(key);
            if (other !== undefined && other !== index) {
                neighbours[other].add(index);
                neighbours[index].add(other);
            } else owners.set(key, index);
        });
    });

    const used = new Set();
    const panels = [];
    for (let seed = 0; seed < quads.length; seed++) {
        if (used.has(seed)) continue;
        let bounds = boxes[seed];
        const selected = [seed];
        used.add(seed);
        for (let i = 0; i < selected.length; i++) {
            for (const neighbour of neighbours[selected[i]]) {
                if (used.has(neighbour)) continue;
                const [x0,y0,x1,y1] = boxes[neighbour];
                const union = [Math.min(bounds[0],x0), Math.min(bounds[1],y0),
                    Math.max(bounds[2],x1), Math.max(bounds[3],y1)];
                if (!fits(union)) continue;
                selected.push(neighbour);
                used.add(neighbour);
                bounds = union;
            }
        }
        const quads2D = selected.sort((a,b) => a-b).map(index => quads[index]);
        const areaM2 = quads2D.reduce((total, quad) => total + Math.abs(quad.reduce((sum, [x,y], index) => {
            const [nextX,nextY] = quad[(index + 1) % quad.length];
            return sum + x * nextY - y * nextX;
        }, 0)) * 0.5, 0);
        panels.push({ ...bar, centerlineLengthM: null, bbox2D: bounds, quads2D,
            areaM2, holes2D: holesForSplit(quads2D) });
    }
    return panels.map((panel, index) => ({ ...panel, partIndex: index + 1, partCount: panels.length }));
}

/** Pack full-scale panel bounds with a 10 mm edge margin and 10 mm part clearance. */
export function packFabricationSheets(unrolled, widthM, heightM, { holesForSplit = () => [] } = {}) {
    const margin = 0.01;
    const gap = 0.01;
    const sheetGap = 0.08;
    const epsilon = 1e-8;
    const sheets = [];
    const free = [];
    const bars = [];
    const oversized = [];
    const usableW = widthM - 2 * margin;
    const usableH = heightM - 2 * margin;
    const addSheet = () => {
        const sheetIndex = sheets.length;
        const x = sheetIndex * (widthM + sheetGap);
        sheets.push({ sheetIndex, widthM, heightM, bbox2D: [x, 0, x + widthM, heightM] });
        free.push({ sheetIndex, x: x + margin, y: margin, w: usableW, h: usableH });
    };
    const fits = ([x0,y0,x1,y1]) => {
        const w = x1 - x0, h = y1 - y0;
        return (w <= usableW + epsilon && h <= usableH + epsilon) ||
            (h <= usableW + epsilon && w <= usableH + epsilon);
    };
    const panels = unrolled.bars.flatMap(bar => fits(bar.bbox2D) ? [bar] : splitAlongQuadEdges(bar, fits, holesForSplit));
    const parts = panels.map(bar => {
        const [x, y, right, top] = bar.bbox2D;
        return { bar, x, y, w: right - x, h: top - y };
    }).sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h));

    for (const part of parts) {
        const orientations = [
            { w: part.w, h: part.h, rotated: false },
            { w: part.h, h: part.w, rotated: true }
        ].filter(rect => rect.w <= usableW + epsilon && rect.h <= usableH + epsilon);
        if (!orientations.length) {
            oversized.push({ edgeIndex: part.bar.edgeIndex, widthM: part.w, heightM: part.h });
            continue;
        }
        let choice;
        free.forEach((space, index) => {
            for (const rect of orientations) {
                if (rect.w > space.w + epsilon || rect.h > space.h + epsilon) continue;
                const waste = space.w * space.h - rect.w * rect.h;
                if (!choice || waste < choice.waste - epsilon) choice = { index, rect, waste };
            }
        });
        if (!choice) {
            addSheet();
            choice = { index: free.length - 1, rect: orientations[0] };
        }
        const { rect } = choice;
        const [space] = free.splice(choice.index, 1);
        const right = space.w - rect.w - gap;
        const above = space.h - rect.h - gap;
        if (right > epsilon) {
            free.push({ ...space, x: space.x + rect.w + gap, w: right, h: rect.h });
        }
        if (above > epsilon) {
            free.push({ ...space, y: space.y + rect.h + gap, h: above });
        }
        const toSheet = (x, y) => rect.rotated
            ? [space.x + part.h - (y - part.y), space.y + x - part.x]
            : [space.x + x - part.x, space.y + y - part.y];
        bars.push({
            ...part.bar,
            sheetIndex: space.sheetIndex,
            bbox2D: [space.x, space.y, space.x + rect.w, space.y + rect.h],
            quads2D: part.bar.quads2D.map(quad => quad.map(([x, y]) => toSheet(x, y))),
            holes2D: (part.bar.holes2D || []).map(hole => {
                const [x, y] = toSheet(hole.x, hole.y);
                return { ...hole, x, y };
            })
        });
    }
    if (!sheets.length) addSheet();
    bars.sort((a, b) => a.edgeIndex - b.edgeIndex || (a.partIndex || 0) - (b.partIndex || 0));
    return {
        ...unrolled, bars, sheets, oversized,
        barCount: bars.length,
        sheetCount: sheets.length,
        laserBedSizeM: [widthM, heightM],
        totalUnrolledSurfaceAreaM2: bars.reduce((sum, bar) => sum + (bar.areaM2 || 0), 0)
    };
}
