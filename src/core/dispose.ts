import {
  InstancedMesh, Mesh, Line, Points, ShaderMaterial, SkinnedMesh, Texture,
  type BufferGeometry, type Material, type Object3D, type Skeleton,
} from 'three'

// Only for final teardown. A model can share textures, rig and geometry across
// the scene and the source GLTF, including meshes currently out of view.
export function disposeScene(...roots: Object3D[]) {
  const geometries = new Set<BufferGeometry>()
  const materials = new Set<Material>()
  const textures = new Set<Texture>()
  const skeletons = new Set<Skeleton>()
  function collect(value: unknown) {
    if (value instanceof Texture && !value.isRenderTargetTexture) textures.add(value)
  }
  for (const root of roots) {
    root.traverse(node => {
      if (!(node instanceof Mesh || node instanceof Line || node instanceof Points)) return
      geometries.add(node.geometry)
      if (node instanceof InstancedMesh) node.dispose()
      if (node instanceof SkinnedMesh) skeletons.add(node.skeleton)
      if (Array.isArray(node.material)) node.material.forEach(m => materials.add(m))
      else materials.add(node.material)
    })
  }
  for (const material of materials) {
    Object.values(material).forEach(collect)
    if (material instanceof ShaderMaterial) {
      for (const uniform of Object.values(material.uniforms)) collect(uniform.value)
    }
    material.dispose()
  }
  for (const geometry of geometries) geometry.dispose()
  for (const skeleton of skeletons) skeleton.dispose()
  for (const texture of textures) texture.dispose()
}
