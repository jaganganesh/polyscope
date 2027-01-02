import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  collectGeometryStats,
  disposeObject3D,
  loadModelFromFiles,
  normalizeAndCenter,
  resolveRelativeUrl,
} from './loadModel';

describe('loadModel', () => {
  it('resolves relative, Windows-style, and URL-encoded companion paths', () => {
    const urlMap = new Map<string, string>([
      ['wood diffuse.png', 'blob:wood'],
      ['image_0.jpg', 'blob:img0'],
    ]);

    expect(resolveRelativeUrl('textures/wood%20diffuse.png?v=1', urlMap)).toBe('blob:wood');
    expect(resolveRelativeUrl('C:\\Assets\\Image_0.JPG#hash', urlMap)).toBe('blob:img0');
    expect(resolveRelativeUrl('missing.png', urlMap)).toBeNull();
  });

  it('normalizes, grounds on y = 0, and preserves existing root offsets', () => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(10, 20, 10),
      new THREE.MeshStandardMaterial(),
    );
    mesh.position.set(5, 15, -3);

    const { pivot, rawSize } = normalizeAndCenter(mesh);
    expect(rawSize.x).toBeCloseTo(10);
    expect(rawSize.y).toBeCloseTo(20);
    expect(rawSize.z).toBeCloseTo(10);

    pivot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(pivot);
    const center = box.getCenter(new THREE.Vector3());
    expect(box.min.y).toBeCloseTo(0, 4);
    expect(center.x).toBeCloseTo(0, 4);
    expect(center.z).toBeCloseTo(0, 4);
    expect(box.max.y).toBeCloseTo(2.4, 4);
  });

  it('collects vertex, triangle, and mesh statistics accurately', () => {
    const group = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    group.add(box);

    const stats = collectGeometryStats(group, 'cube.glb', 'glb', new THREE.Vector3(1, 1, 1));
    expect(stats.meshCount).toBe(1);
    expect(stats.triangleCount).toBe(12);
    expect(stats.vertexCount).toBe(24);
  });

  it('disposes shared geometries, materials, and textures without throwing', () => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const tex = new THREE.Texture();
    const mat = new THREE.MeshStandardMaterial({ map: tex });
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geo, mat), new THREE.Mesh(geo, mat));

    const geoSpy = vi.spyOn(geo, 'dispose');
    const matSpy = vi.spyOn(mat, 'dispose');
    const texSpy = vi.spyOn(tex, 'dispose');

    disposeObject3D(group);
    expect(geoSpy).toHaveBeenCalledTimes(1);
    expect(matSpy).toHaveBeenCalledTimes(1);
    expect(texSpy).toHaveBeenCalledTimes(1);
  });

  it('rejects empty or unsupported file lists', async () => {
    await expect(loadModelFromFiles([])).rejects.toThrow('No file selected.');
    const txt = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await expect(loadModelFromFiles([txt])).rejects.toThrow('Unsupported format');
  });

  it('loads an ASCII .obj file and warns when .mtl is missing', async () => {
    const objContent = ['v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'f 1 2 3'].join('\n');
    const objFile = new File([objContent], 'triangle.obj', { type: 'text/plain' });

    const result = await loadModelFromFiles([objFile]);
    expect(result.stats.format).toBe('obj');
    expect(result.stats.triangleCount).toBe(1);
    expect(result.warnings.some((w) => w.includes('without an .mtl'))).toBe(true);
    disposeObject3D(result.object);
  });
});
