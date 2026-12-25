import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { disposeScene } from '../src/core/dispose.ts'
import { ground, terrain } from '../src/world/valley.ts'
import { bankX, bankZ } from '../src/world/ravine.ts'
import { deerHerd } from '../src/world/vegetation/deer.ts'
import { macaque } from '../src/world/vegetation/macaque.ts'
import { canopyBirds } from '../src/world/vegetation/canopy-birds.ts'
import { understory } from '../src/world/vegetation/understory.ts'
import { furMaterial } from '../src/world/vegetation/fur.ts'

terrain(new T.Scene(),new T.MeshBasicMaterial())

test('each deer has one skinned surface, with grounded hooves and independent reactions', () => {
  const group = new T.Group()
  const herd = deerHerd(group,furMaterial())
  const doe = group.getObjectByName('梅花鹿'), calf = group.getObjectByName('幼鹿')
  const animals = group.children.filter(child => child.isSkinnedMesh)
  assert.equal(animals.length,3)
  for (const mesh of animals) {
    assert.equal(mesh.material,doe.material)
    const {skinWeight,skinIndex} = mesh.geometry.attributes
    for (let i=0;i<skinWeight.count;i++) {
      assert.ok(Math.abs(skinWeight.getX(i) + skinWeight.getY(i) - 1) < 1e-6)
      assert.ok(skinIndex.getX(i) < mesh.skeleton.bones.length)
    }
  }
  const hoof = new T.Vector3()
  function checkFeet() {
    const feet = doe.skeleton.bones.filter(b => b.name === 'hoof')
    assert.equal(feet.length,4)
    for (const b of feet) {
      b.getWorldPosition(hoof)
      const y = ground(bankX(hoof.x,hoof.z),bankZ(hoof.x,hoof.z))
      assert.ok(Math.abs(hoof.y-y-.075*doe.scale.y) < .035)
    }
  }
  herd(-34,0,2,0,0)
  checkFeet()
  const home = doe.position.clone(), near = calf.position.clone()
  herd(-34,0,2,.1,80)
  herd(-34,0,2,.72,80)
  assert.ok(doe.position.z < home.z)
  assert.equal(calf.position.z,near.z)
  for(let frame=46; frame<=270; frame++) {
    herd(-34,-10,2,frame/60,0)
    assert.ok(doe.skeleton.bones.every(b => Number.isFinite(b.quaternion.lengthSq())))
  }
  checkFeet()
  assert.ok(doe.position.z < home.z-10 && calf.position.z < near.z-10)
  for(let frame=271; frame<=720; frame++) herd(-34,-10,2,frame/60,0)
  assert.ok(doe.position.z < home.z-10)
  for(let frame=721; frame<=1860; frame++) herd(4,10,4,frame/60,0)
  assert.equal(doe.position.z,home.z)
  herd(400,0,30,32,120)
  assert.ok(animals.every(mesh=>!mesh.visible))
  disposeScene(group)
})

test('fruit moves with the hand, falls away and disappears at water level', () => {
  const tree = new T.Group()
  tree.position.set(78,1.6,-13)
  const feed = macaque(tree,furMaterial())
  const fruit = tree.getObjectByName('朱果')
  // The first bite peaks at 10.1 s, the hand opens at 14 s.
  feed(10.1,0)
  const lifted = fruit.position.y
  feed(13.95,0)
  assert.ok(lifted > fruit.position.y+.04)
  const held = fruit.position.clone()
  feed(14.01,0)
  assert.ok(fruit.position.distanceTo(held)<.05)
  feed(14.6,0)
  assert.ok(fruit.position.y<held.y-1)
  feed(15.4,0)
  assert.ok(fruit.position.y + tree.position.y < .06)
  feed(16.4,0)
  assert.equal(fruit.visible,false)
  disposeScene(tree)
})

test('the canopy flock launches once per pass and shares a single draw', () => {
  const trees = new T.Group(), fly = canopyBirds(trees)
  const birds = trees.getObjectByName('惊鸟')
  fly(0,false)
  assert.equal(birds.visible,false)
  fly(1,true)
  fly(2,false)
  assert.ok(birds.isInstancedMesh && birds.count === 13 && birds.visible)
  const matrix = new T.Matrix4()
  birds.getMatrixAt(0,matrix)
  const y = matrix.elements[13]
  fly(4,true)
  birds.getMatrixAt(0,matrix)
  assert.ok(matrix.elements[13] > y)
  fly(10,true)
  assert.equal(birds.visible,false)
  fly(19,true)
  assert.ok(birds.visible)
  disposeScene(trees)
})

test('bank plants survive mirror-only views and refresh immediately after a fast turn', () => {
  const forest = new T.Group(), cull = understory(forest,{value:0})
  function camera(towardsBank) {
    const camera = new T.PerspectiveCamera(32,1.6,.1,130)
    camera.position.set(bankX(-40,0),3,bankZ(-40,0))
    camera.lookAt(bankX(-40,towardsBank?-15:15),2,bankZ(-40,towardsBank?-15:15))
    camera.updateMatrixWorld()
    return camera
  }
  const north = camera(true), south = camera(false)
  const total = () => forest.children.reduce((n,mesh)=>n+mesh.count,0)
  cull(north,null)
  const visible=total()
  assert.ok(visible>0)
  cull(north,south)
  assert.ok(total()>visible)
  cull(south,null)
  assert.ok(total()>0)
  cull(north,null)
  assert.equal(total(),visible)
  north.position.y = 290
  north.updateMatrixWorld()
  cull(north,null)
  assert.equal(total(),0)
  disposeScene(forest)
})
