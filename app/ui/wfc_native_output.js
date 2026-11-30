import * as THREE from 'three';
import { appState } from './state/workbench_state.js';
import { appendTileInstance3D, subdivideTileSurface } from './tabs/tab1_tiles.js';
import { applyOutlinerVisibility } from './display/display_hud.js';
import {
    viewport, clearGroup, makeFatLineSegments, makeFatMaterial, modelBoxToWorld,
    recomputeModelBox, resizeViewport, zoomToBox, requestRender
} from './display/viewport_scene.js';

export function renderNativeWfcOutput(data, visible) {
    if (!viewport.mainGroup) return false;
    let group = viewport.wfcOutputGroup;
    if (!group) {
        group = new THREE.Group();
        viewport.mainGroup.add(group);
        viewport.wfcOutputGroup = group;
    }
    if (!visible || !data?.cells?.length) {
        group.visible = false;
        viewport.wfcOutputBounds = null;
        viewport.wfcOutputStatus = null;
        return false;
    }

    if (group.userData.source !== data) {
        clearGroup(group);
        const size = data.size;
        const half = size / 2;
        const byKey = new Map(appState.TILES.map(tile => [tile.key, tile]));
        const groups = new Map();
        const bounds = new THREE.Box3();
        const center = new THREE.Vector3();
        const corner = new THREE.Vector3();
        for (const cell of data.cells) {
            if (!byKey.has(cell.key)) continue;
            if (!groups.has(cell.key)) groups.set(cell.key, []);
            groups.get(cell.key).push(cell);
            center.set((cell.x + 0.5 - data.nx / 2) * size, (data.nz / 2 - cell.z - 0.5) * size, (cell.y + 0.5) * size);
            bounds.expandByPoint(corner.copy(center).addScalar(-half));
            bounds.expandByPoint(corner.copy(center).addScalar(half));
        }

        const level = Math.max(0, Math.min(2, Math.trunc(data.subdivision) || 0));
        let wireBudget = 180000;
        for (const [key, cells] of groups) {
            const prototype = new THREE.Group();
            const tile = subdivideTileSurface(byKey.get(key), level);
            appendTileInstance3D(prototype, tile, new THREE.Vector3(), 1, false, false, { surfaceOnly: true });
            const surface = prototype.children.find(object => object.isMesh && !object.isLineSegments2);
            if (!surface) { clearGroup(prototype); continue; }
            prototype.remove(surface);
            const mesh = new THREE.InstancedMesh(surface.geometry, surface.material, cells.length);
            const transform = new THREE.Object3D();
            const wire = prototype.children[0]?.geometry;
            const starts = wire?.getAttribute('instanceStart');
            const ends = wire?.getAttribute('instanceEnd');
            const vertices = wire?.getAttribute('position');
            const wirePoints = [];
            const segmentCount = starts?.count ?? (vertices?.count || 0) / 2;
            const segments = level && segmentCount * cells.length > wireBudget ? 0 : segmentCount;
            wireBudget -= segments * cells.length;
            cells.forEach((cell, index) => {
                transform.position.set((cell.x + 0.5 - data.nx / 2) * size, (data.nz / 2 - cell.z - 0.5) * size, (cell.y + 0.5) * size);
                transform.rotation.z = cell.turn * Math.PI / 2;
                transform.scale.setScalar(size);
                transform.updateMatrix();
                mesh.setMatrixAt(index, transform.matrix);
                for (let i = 0; i < segments; i++) {
                    for (let end = 0; end < 2; end++) {
                        const source = starts ? (end ? ends : starts) : vertices;
                        corner.fromBufferAttribute(source, starts ? i : i * 2 + end).applyMatrix4(transform.matrix);
                        wirePoints.push(corner.x, corner.y, corner.z);
                    }
                }
            });
            mesh.instanceMatrix.needsUpdate = true;
            mesh.computeBoundingSphere();
            group.add(mesh);
            if (wirePoints.length) group.add(makeFatLineSegments(new Float32Array(wirePoints),
                makeFatMaterial(0x1e293b, Math.max(0.75, (appState.edgeDisplayWidthPx || 1.5) * 0.75),
                    { disposeOnClear: true, transparent: true, opacity: 0.35 })));
            clearGroup(prototype);
        }
        group.userData.source = data;
        group.userData.bounds = bounds;
    }

    group.visible = group.children.length > 0;
    viewport.wfcOutputBounds = group.visible ? group.userData.bounds : null;
    if (!group.visible) return false;
    viewport.wfcOutputStatus = `units: m · grid: ${data.nx}×${data.nz}×${data.ny} · WFC · ${data.cells.length} placed${data.subdivision ? ' · CC ×' + data.subdivision : ''}`;
    resizeViewport();
    applyOutlinerVisibility();
    recomputeModelBox();
    if (!data.keepCamera) fitNativeWfcOutput();
    requestRender();
    return true;
}

export function fitNativeWfcOutput() {
    if (!viewport.wfcOutputGroup?.visible || !viewport.wfcOutputBounds) return false;
    const bounds = modelBoxToWorld(viewport.wfcOutputBounds);
    const margin = bounds.getSize(new THREE.Vector3()).length() * 0.075;
    zoomToBox(bounds.expandByScalar(margin), { force: true });
    return true;
}

export function relayNativeWfcInput(data, frame) {
    const canvas = viewport.renderer?.domElement;
    if (!canvas || !viewport.wfcOutputGroup?.visible) return;
    const frameBounds = frame.getBoundingClientRect();
    const event = { ...data, clientX: frameBounds.left + data.clientX,
        clientY: frameBounds.top + data.clientY, bubbles: true, cancelable: true };
    if (data.type === 'wheel') {
        canvas.dispatchEvent(new WheelEvent('wheel', event));
    } else {
        const capture = canvas.setPointerCapture;
        const release = canvas.releasePointerCapture;
        canvas.setPointerCapture = function (id) {
            try { capture.call(this, id); } catch (error) {
                if (error.name !== 'NotFoundError') throw error;
            }
        };
        canvas.releasePointerCapture = function (id) {
            if (this.hasPointerCapture(id)) release.call(this, id);
        };
        try { canvas.dispatchEvent(new PointerEvent(data.type, event)); }
        finally {
            canvas.setPointerCapture = capture;
            canvas.releasePointerCapture = release;
        }
    }
    requestRender();
}
