import { appState, actions } from './state/workbench_state.js';
import { snapshotTiles } from './standalone_top_tiles.js';
import { fitNativeWfcOutput, relayNativeWfcInput, renderNativeWfcOutput } from './wfc_native_output.js';

const topButton = document.getElementById('wfc-topo-tab');
const panel = document.getElementById('standalone-top');
const frame = panel?.querySelector('iframe');
let frameReady = false;
let runPending = false;
let output;
let editing = '';

function updatePresentation() {
    const native = renderNativeWfcOutput(output, Boolean(panel && !panel.hidden && !editing));
    panel?.parentElement.classList.toggle('seamform-native-wfc', native);
    panel?.parentElement.classList.toggle('seamform-wfc-rules', !panel.hidden && editing === 'rules');
    frame?.contentWindow.postMessage({ type: 'seamform:native-output', active: native }, window.location.origin);
}

function sendTiles() {
    if (!frameReady || panel.hidden) return;
    frame.contentWindow.postMessage({
        type: 'seamform:tiles',
        tiles: snapshotTiles(),
        voxelSize: appState.VOXEL_SIZE,
        theme: document.documentElement.dataset.theme,
        run: runPending
    }, window.location.origin);
    runPending = false;
}

export function handleWfcViewportAction(action) {
    if (!frameReady || !panel || panel.hidden) return false;
    if (action === 'display' && editing !== 'rules') return false;
    if (action === 'fit' && !editing && fitNativeWfcOutput()) return true;
    frame.contentWindow.postMessage({ type: 'seamform:viewport-action', action }, window.location.origin);
    return true;
}

export function setWfcWorkspaceVisible(visible) {
    if (!panel) return;
    panel.hidden = !visible;
    if (!visible) {
        runPending = false;
        updatePresentation();
        return;
    }
    if (!frame.hasAttribute('src')) frame.src = frame.dataset.src;
    else {
        sendTiles();
        updatePresentation();
    }
}

document.addEventListener('click', event => {
    if (!event.target.closest('#btn-tiles-run-wfc')) return;
    runPending = true;
    actions.switchTab?.('tab-topo');
    topButton?.focus();
});

window.addEventListener('message', event => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== window.location.origin) return;
    if (event.data?.type === 'seamform:request-tiles') {
        frameReady = true;
        output = null;
        editing = '';
        sendTiles();
        updatePresentation();
    } else if (event.data?.type === 'seamform:wfc-output') {
        output = event.data.output;
        updatePresentation();
    } else if (event.data?.type === 'seamform:wfc-editing') {
        editing = event.data.editor || '';
        updatePresentation();
    } else if (event.data?.type === 'seamform:wfc-input' && !panel.hidden && !editing) {
        relayNativeWfcInput(event.data.input, frame);
    }
});
