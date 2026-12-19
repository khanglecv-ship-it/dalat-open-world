import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// Export the hand-built landmark groups (and sample procedural assets) to GLB for reuse in Unity/Blender.
// Each group is exported in a LOCAL frame (its own origin), and its placement in game coordinates
// (x, y, z, yaw — UTM 49N local frame, see DATA_SOURCES.md) is written to public/models/placements.json.
// Custom shader tweaks (onBeforeCompile procedural detail) do not survive export: materials arrive as plain
// PBR materials with their base colour/maps. ShaderMaterial parts (light shafts, sky) are skipped.
export async function exportModels(qa, names = null) {
  const exporter = new GLTFExporter();
  const groups = [];
  qa.scene.traverse(o => { if (o.isGroup && o.name && /^landmark:|^tuyen_lam_structures$/.test(o.name)) groups.push(o); });
  const placements = {}; const results = [];
  for (const g of groups) {
    const name = g.name.replace(/^landmark:/, '').replace(/[^a-z0-9_]+/gi, '_');
    if (names && !names.includes(name)) continue;
    const clone = g.clone(true);
    clone.position.set(0, 0, 0); clone.rotation.set(0, 0, 0); clone.updateMatrixWorld(true);
    clone.traverse(o => { if (o.isMesh && (o.material?.isShaderMaterial || o.material?.isPointsMaterial)) o.visible = false; if (o.isPoints || o.isLight) o.visible = false; });
    const glb = await exporter.parseAsync(clone, { binary: true, onlyVisible: true, maxTextureSize: 1024 });
    const b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(new Blob([glb], { type: 'model/gltf-binary' })); });
    const path = `public/models/${name}.glb`;
    const r = await fetch('/__save?path=' + encodeURIComponent(path), { method: 'POST', body: b64 });
    placements[name] = { x: +g.position.x.toFixed(3), y: +g.position.y.toFixed(3), z: +g.position.z.toFixed(3), yaw: +g.rotation.y.toFixed(5), bytes: glb.byteLength };
    results.push({ name, bytes: glb.byteLength, ok: r.ok });
  }
  await fetch('/__save?path=' + encodeURIComponent('public/models/placements.json'), { method: 'POST', body: JSON.stringify({ frame: 'game: x=E-220850, z=-(N-1321490), y=m EGM2008; yaw about +y (radians)', placements }, null, 1) });
  return results;
}
