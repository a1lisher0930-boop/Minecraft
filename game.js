const canvas = document.getElementById('game');
const start = document.getElementById('start');
const startBtn = document.getElementById('startBtn');
const selectedBlockLabel = document.getElementById('selectedBlock');
const heartsEl = document.getElementById('hearts');
const hungerEl = document.getElementById('hunger');
const hotbarSlots = [...document.querySelectorAll('#hotbar .slot')];
const inventory = document.getElementById('inventory');
const inventoryList = document.getElementById('inventoryList');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 24, 100);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 300);
camera.position.set(0, 0, 0);

const controlEvents = new EventTarget();
const yawObject = new THREE.Object3D();
const pitchObject = new THREE.Object3D();
yawObject.add(pitchObject);
pitchObject.add(camera);
scene.add(yawObject);

const controls = {
  isLocked: false,
  getObject() {
    return yawObject;
  },
  lock() {
    const target = renderer.domElement;
    if (target.requestPointerLock) target.requestPointerLock();
  },
  unlock() {
    if (document.exitPointerLock) document.exitPointerLock();
  },
  addEventListener(type, fn) {
    controlEvents.addEventListener(type, fn);
  },
  removeEventListener(type, fn) {
    controlEvents.removeEventListener(type, fn);
  }
};

let inventoryOpen = false;

function tryStartGame() {
  if (inventoryOpen) return;
  if (!controls.isLocked) controls.lock();
}

startBtn.addEventListener('click', tryStartGame);
start.addEventListener('click', (event) => {
  if (event.target === start) tryStartGame();
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'Enter' && start.style.display !== 'none' && !inventoryOpen) tryStartGame();
});

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  controls.isLocked = locked;

  if (locked) {
    start.style.display = 'none';
    controlEvents.dispatchEvent(new Event('lock'));
  } else {
    if (inventoryOpen) start.style.display = 'none';
    else start.style.display = 'grid';
    controlEvents.dispatchEvent(new Event('unlock'));
  }
});

document.addEventListener('mousemove', (event) => {
  if (!controls.isLocked) return;

  const sensitivity = 0.0022;
  yawObject.rotation.y -= event.movementX * sensitivity;
  pitchObject.rotation.x -= event.movementY * sensitivity;

  const maxPitch = Math.PI / 2 - 0.01;
  if (pitchObject.rotation.x > maxPitch) pitchObject.rotation.x = maxPitch;
  if (pitchObject.rotation.x < -maxPitch) pitchObject.rotation.x = -maxPitch;
});

const hemi = new THREE.HemisphereLight(0xddeeff, 0x5f7d42, 0.8);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffffff, 0.88);
sun.position.set(35, 46, -22);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.top = 60;
sun.shadow.camera.bottom = -60;
sun.shadow.camera.left = -60;
sun.shadow.camera.right = 60;
scene.add(sun);

const blockSize = 1;
const worldRadius = 20;
const worldHeight = 7;
const seaLevel = 6;
const expandMargin = 8;
const expandStep = 12;
const interactDistance = 6;

const textureSet = {
  grassTop: createColorTexture('#7cbe4e', 52),
  grassSide: createGrassSideTexture('#7cbe4e', '#8f5f35'),
  dirt: createColorTexture('#8f5f35', 52),
  stone: createColorTexture('#909090', 46),
  planks: createPlankTexture('#b98957'),
  sand: createColorTexture('#d7c27f', 42),
  water: createWaterTexture('#3f76e4'),
  coalOre: createOreTexture('#8f8f8f', '#2f2f2f'),
  ironOre: createOreTexture('#8f8f8f', '#b67f4e'),
  leaves: createLeafTexture('#4f8c3d'),
  woodSide: createWoodTexture('#9b6f44'),
  woodTop: createWoodTopTexture('#7e562f')
};

const blockMaterials = {
  grass: [
    new THREE.MeshLambertMaterial({ map: textureSet.grassSide }),
    new THREE.MeshLambertMaterial({ map: textureSet.grassSide }),
    new THREE.MeshLambertMaterial({ map: textureSet.grassTop }),
    new THREE.MeshLambertMaterial({ map: textureSet.dirt }),
    new THREE.MeshLambertMaterial({ map: textureSet.grassSide }),
    new THREE.MeshLambertMaterial({ map: textureSet.grassSide })
  ],
  dirt: new THREE.MeshLambertMaterial({ map: textureSet.dirt }),
  stone: new THREE.MeshLambertMaterial({ map: textureSet.stone }),
  sand: new THREE.MeshLambertMaterial({ map: textureSet.sand }),
  planks: new THREE.MeshLambertMaterial({ map: textureSet.planks }),
  log: [
    new THREE.MeshLambertMaterial({ map: textureSet.woodSide }),
    new THREE.MeshLambertMaterial({ map: textureSet.woodSide }),
    new THREE.MeshLambertMaterial({ map: textureSet.woodTop }),
    new THREE.MeshLambertMaterial({ map: textureSet.woodTop }),
    new THREE.MeshLambertMaterial({ map: textureSet.woodSide }),
    new THREE.MeshLambertMaterial({ map: textureSet.woodSide })
  ],
  leaves: new THREE.MeshLambertMaterial({ map: textureSet.leaves, transparent: true, alphaTest: 0.2 }),
  water: new THREE.MeshLambertMaterial({ map: textureSet.water, transparent: true, opacity: 0.72 }),
  coalOre: new THREE.MeshLambertMaterial({ map: textureSet.coalOre }),
  ironOre: new THREE.MeshLambertMaterial({ map: textureSet.ironOre })
};

const EMPTY_ITEM = {
  id: 'empty',
  label: "Bo'sh",
  short: '--',
  kind: 'empty',
  canBreak: false,
  power: 0,
  cooldown: 0.2,
  count: 0,
  stackable: true,
  maxStack: 64
};

const ITEM_DEFS = {
  mutton: { id: 'mutton', label: "Qo'y go'shti", short: 'GOSH', kind: 'food', canBreak: true, power: 0.9, cooldown: 0.2, count: 1, stackable: true, maxStack: 64, hungerFill: 2 }
};

const hotbarItems = [
  { id: 'hand', label: 'Qol', short: 'QOL', kind: 'tool', canBreak: true, power: 1.0, cooldown: 0.18, count: 1, stackable: false, maxStack: 1 },
  { id: 'sword', label: 'Qilich', short: 'QILICH', kind: 'tool', canBreak: true, power: 1.1, cooldown: 0.16, count: 1, stackable: false, maxStack: 1 },
  { id: 'pickaxe', label: 'Kirka', short: 'KIRKA', kind: 'tool', canBreak: true, power: 2.0, cooldown: 0.12, goodFor: ['stone'], count: 1, stackable: false, maxStack: 1 },
  { id: 'axe', label: 'Bolta', short: 'BOLTA', kind: 'tool', canBreak: true, power: 1.8, cooldown: 0.12, goodFor: ['log', 'planks'], count: 1, stackable: false, maxStack: 1 },
  { id: 'dirt', label: 'Dirt', short: 'DIRT', kind: 'block', canBreak: true, power: 0.9, cooldown: 0.20, count: 64, stackable: true, maxStack: 64 },
  { id: 'stone', label: 'Stone', short: 'STONE', kind: 'block', canBreak: true, power: 0.8, cooldown: 0.22, count: 64, stackable: true, maxStack: 64 },
  { id: 'grass', label: 'Grass', short: 'GRASS', kind: 'block', canBreak: true, power: 0.9, cooldown: 0.20, count: 64, stackable: true, maxStack: 64 },
  { id: 'planks', label: 'Planks', short: 'PLANK', kind: 'block', canBreak: true, power: 0.9, cooldown: 0.20, count: 64, stackable: true, maxStack: 64 },
  { ...EMPTY_ITEM }
];

let selectedIndex = 0;
let swingTimer = 0;

const heldGroup = new THREE.Group();
heldGroup.position.set(0.48, -0.48, -0.75);
camera.add(heldGroup);

const heldLight = new THREE.AmbientLight(0xffffff, 0.7);
heldGroup.add(heldLight);

const heldMats = {
  hand: new THREE.MeshLambertMaterial({ color: 0xf1c39a }),
  sword: new THREE.MeshLambertMaterial({ color: 0xaeb6bf }),
  pickaxe: new THREE.MeshLambertMaterial({ color: 0x7f858a }),
  axe: new THREE.MeshLambertMaterial({ color: 0x7b5a3b })
};

let heldMesh = null;

const blockGeo = new THREE.BoxGeometry(blockSize, blockSize, blockSize);
const blocks = new Map();
const blockObjects = [];

const targetOutline = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)),
  new THREE.LineBasicMaterial({ color: 0x000000 })
);
targetOutline.visible = false;
scene.add(targetOutline);

function key(x, y, z) {
  return `${x}|${y}|${z}`;
}

const generatedColumns = new Set();
let worldMinX = -worldRadius;
let worldMaxX = worldRadius;
let worldMinZ = -worldRadius;
let worldMaxZ = worldRadius;

function addBlock(x, y, z, type = 'grass') {
  const id = key(x, y, z);
  if (blocks.has(id)) return;

  const material = blockMaterials[type] || blockMaterials.dirt;
  const mesh = new THREE.Mesh(blockGeo, material);
  mesh.castShadow = type !== 'leaves' && type !== 'water';
  mesh.receiveShadow = true;
  mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
  mesh.userData.grid = { x, y, z, type };
  mesh.userData.solid = type !== 'water';
  mesh.userData.interactable = type !== 'water';

  scene.add(mesh);
  blocks.set(id, mesh);
  if (mesh.userData.interactable) blockObjects.push(mesh);
}

function removeBlock(x, y, z) {
  const id = key(x, y, z);
  const mesh = blocks.get(id);
  if (!mesh) return;

  scene.remove(mesh);
  blocks.delete(id);

  const idx = blockObjects.indexOf(mesh);
  if (idx >= 0) blockObjects.splice(idx, 1);
}

function getTerrainHeight(x, z) {
  const hills = Math.sin(x * 0.28) * 1.8 + Math.cos(z * 0.21) * 1.8;
  const detail = Math.sin((x + z) * 0.63) * 0.7;
  return Math.max(3, Math.floor(worldHeight + hills + detail));
}

function placeTree(x, y, z) {
  const trunkHeight = 3 + Math.floor(Math.random() * 2);

  for (let i = 1; i <= trunkHeight; i++) addBlock(x, y + i, z, 'log');

  const top = y + trunkHeight;
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        const dist = Math.abs(dx) + Math.abs(dz) + Math.abs(dy);
        if (dist > 4) continue;
        if (!blocks.has(key(x + dx, top + dy, z + dz))) addBlock(x + dx, top + dy, z + dz, 'leaves');
      }
    }
  }
}

function getBiome(x, z) {
  const v = Math.sin(x * 0.05) + Math.cos(z * 0.06) + Math.sin((x - z) * 0.03);
  if (v > 1.15) return 'forest';
  if (v < -0.75) return 'desert';
  return 'plains';
}

function getOreType(x, y, z) {
  const n = Math.abs(Math.sin(x * 0.37 + z * 0.21 + y * 0.53));
  if (y < 5 && n > 0.93) return 'ironOre';
  if (y < 9 && n > 0.84) return 'coalOre';
  return 'stone';
}

function generateColumn(x, z) {
  const columnKey = `${x}|${z}`;
  if (generatedColumns.has(columnKey)) return;
  generatedColumns.add(columnKey);

  const biome = getBiome(x, z);
  const topY = getTerrainHeight(x, z);

  for (let y = 0; y <= topY; y++) {
    if (y === topY) {
      const nearBeach = topY <= seaLevel;
      const topType = nearBeach || biome === 'desert' ? 'sand' : 'grass';
      addBlock(x, y, z, topType);
    } else if (y > topY - 3) {
      addBlock(x, y, z, biome === 'desert' ? 'sand' : 'dirt');
    } else {
      addBlock(x, y, z, getOreType(x, y, z));
    }
  }

  if (topY < seaLevel) {
    for (let y = topY + 1; y <= seaLevel; y++) addBlock(x, y, z, 'water');
  }

  const treeChance = biome === 'forest' ? 0.028 : (biome === 'plains' ? 0.012 : 0.0);
  const canTree = topY >= seaLevel + 1 && Math.random() < treeChance;
  if (canTree) placeTree(x, topY, z);
}

function generateRange(minX, maxX, minZ, maxZ) {
  for (let x = minX; x <= maxX; x++) {
    for (let z = minZ; z <= maxZ; z++) {
      generateColumn(x, z);
    }
  }
}

function ensureWorldAroundPlayer(position) {
  if (position.x > worldMaxX - expandMargin) {
    generateRange(worldMaxX + 1, worldMaxX + expandStep, worldMinZ, worldMaxZ);
    worldMaxX += expandStep;
  }
  if (position.x < worldMinX + expandMargin) {
    generateRange(worldMinX - expandStep, worldMinX - 1, worldMinZ, worldMaxZ);
    worldMinX -= expandStep;
  }
  if (position.z > worldMaxZ - expandMargin) {
    generateRange(worldMinX, worldMaxX, worldMaxZ + 1, worldMaxZ + expandStep);
    worldMaxZ += expandStep;
  }
  if (position.z < worldMinZ + expandMargin) {
    generateRange(worldMinX, worldMaxX, worldMinZ - expandStep, worldMinZ - 1);
    worldMinZ -= expandStep;
  }
}

generateRange(worldMinX, worldMaxX, worldMinZ, worldMaxZ);

function spawnClouds() {
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff });

  for (let i = 0; i < 18; i++) {
    const cloud = new THREE.Group();
    const parts = 3 + Math.floor(Math.random() * 4);

    for (let p = 0; p < parts; p++) {
      const w = 2 + Math.floor(Math.random() * 2);
      const geo = new THREE.BoxGeometry(w, 1, 2);
      const part = new THREE.Mesh(geo, cloudMat);
      part.position.set((p - parts / 2) * 1.6, 0, (Math.random() - 0.5) * 1.4);
      cloud.add(part);
    }

    cloud.position.set((Math.random() - 0.5) * 120, 22 + Math.random() * 10, (Math.random() - 0.5) * 120);
    scene.add(cloud);
  }
}

spawnClouds();

const sheepTargets = [];
const droppedItems = [];

function createSheep(x, y, z) {
  const sheep = new THREE.Group();

  const woolMat = new THREE.MeshLambertMaterial({ color: 0xf0f0f0 });
  const faceMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
  const legMat = new THREE.MeshLambertMaterial({ color: 0x343434 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.55), woolMat);
  body.position.set(0, 0.78, 0);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.28), faceMat);
  head.position.set(0.58, 0.82, 0);

  sheep.add(body, head);

  const legPos = [
    [0.25, 0.33, 0.18],
    [0.25, 0.33, -0.18],
    [-0.25, 0.33, 0.18],
    [-0.25, 0.33, -0.18]
  ];

  for (const p of legPos) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.12), legMat);
    leg.position.set(p[0], p[1], p[2]);
    sheep.add(leg);
  }

  sheep.position.set(x + 0.5, y + 0.01, z + 0.5);
  sheep.userData.health = 2;

  sheep.traverse((node) => {
    node.userData.sheep = sheep;
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });

  scene.add(sheep);
  sheepTargets.push(sheep);
}

function spawnSheep(count = 8) {
  for (let i = 0; i < count; i++) {
    const x = Math.floor((Math.random() - 0.5) * 32);
    const z = Math.floor((Math.random() - 0.5) * 32);
    const y = getTerrainHeight(x, z) + 1;
    createSheep(x, y, z);
  }
}

function playBeeSound() {
  const audioCtx = window.__mcAudioCtx || (window.__mcAudioCtx = new (window.AudioContext || window.webkitAudioContext)());
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(300, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(210, audioCtx.currentTime + 0.13);
  gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.14);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.14);
}

function getItemDefById(id) {
  if (id === 'empty') return EMPTY_ITEM;
  const inHotbar = hotbarItems.find((it) => it.id === id && it.id !== 'empty');
  if (inHotbar) return { ...inHotbar };
  if (ITEM_DEFS[id]) return { ...ITEM_DEFS[id] };
  return null;
}

function addToInventory(itemId, amount = 1) {
  const base = getItemDefById(itemId);
  if (!base) return false;

  if (base.stackable) {
    const existing = hotbarItems.find((it) => it.id === itemId && it.stackable && it.count < (it.maxStack || 64));
    if (existing) {
      existing.count = Math.min(existing.maxStack || 64, existing.count + amount);
      return true;
    }
  }

  const emptyIndex = hotbarItems.findIndex((it) => !it || it.id === 'empty');
  if (emptyIndex < 0) return false;

  hotbarItems[emptyIndex] = {
    ...base,
    count: base.stackable ? amount : 1
  };
  return true;
}

function removeDroppedItem(index) {
  const data = droppedItems[index];
  if (!data) return;
  scene.remove(data.mesh);
  if (data.mesh.geometry) data.mesh.geometry.dispose();
  if (data.mesh.material) data.mesh.material.dispose();
  droppedItems.splice(index, 1);
}

function spawnDroppedItem(itemId, amount = 1, worldPos = null) {
  const mat = itemId === 'mutton'
    ? new THREE.MeshLambertMaterial({ color: 0xba5e5e })
    : new THREE.MeshLambertMaterial({ color: 0xd9d9d9 });

  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.18), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  if (worldPos) {
    mesh.position.copy(worldPos);
  } else {
    const playerPos = controls.getObject().position;
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(controls.getObject().quaternion);
    forward.y = 0;
    if (forward.lengthSq() > 0) forward.normalize();
    mesh.position.copy(playerPos).addScaledVector(forward, 1.0);
    mesh.position.y -= 0.95;
  }

  scene.add(mesh);
  droppedItems.push({ mesh, itemId, amount, bob: Math.random() * Math.PI * 2, baseY: mesh.position.y });
}

function killSheep(sheep) {
  const index = sheepTargets.indexOf(sheep);
  if (index >= 0) sheepTargets.splice(index, 1);

  const dropPos = sheep.position.clone();
  dropPos.y = Math.max(0.4, dropPos.y - 0.35);
  scene.remove(sheep);
  spawnDroppedItem('mutton', 1, dropPos);
}

function tryAttackSheep() {
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  raycaster.far = interactDistance;
  const hits = raycaster.intersectObjects(sheepTargets, true);
  if (!hits.length) return false;

  const sheep = hits[0].object.userData.sheep;
  if (!sheep) return false;

  triggerSwing();
  playBeeSound();
  sheep.userData.health -= 1;

  if (sheep.userData.health <= 0) {
    killSheep(sheep);
  }

  return true;
}

function updateDroppedItems(dt) {
  const playerPos = controls.getObject().position;

  for (let i = droppedItems.length - 1; i >= 0; i--) {
    const item = droppedItems[i];
    item.bob += dt * 2.2;
    item.mesh.position.y = item.baseY + Math.sin(item.bob) * 0.05;
    item.mesh.rotation.y += dt * 1.3;

    const dist = item.mesh.position.distanceTo(playerPos);
    if (dist <= 1.0) {
      const ok = addToInventory(item.itemId, item.amount);
      if (ok) {
        removeDroppedItem(i);
        setSelectedItem(selectedIndex);
      }
    }
  }
}

function consumeSelectedFood() {
  const item = hotbarItems[selectedIndex] || EMPTY_ITEM;
  if (item.kind !== 'food' || item.id === 'empty') return false;
  if (hunger.current >= hunger.max) return false;

  hunger.current = Math.min(hunger.max, hunger.current + (item.hungerFill || 2));
  updateHungerUI();

  if (item.stackable) {
    item.count = Math.max(0, item.count - 1);
    if (item.count === 0) hotbarItems[selectedIndex] = { ...EMPTY_ITEM };
  } else {
    hotbarItems[selectedIndex] = { ...EMPTY_ITEM };
  }

  triggerSwing();
  setSelectedItem(selectedIndex);
  return true;
}

spawnSheep(10);


const keys = new Set();
window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyE' && !event.repeat) {
    toggleInventory();
    return;
  }

  if (event.code === 'KeyQ' && !event.repeat) {
    dropSelectedItem();
    return;
  }

  let slot = -1;
  if (event.code.startsWith('Digit')) slot = Number(event.code.slice(5)) - 1;
  if (event.code.startsWith('Numpad')) slot = Number(event.code.slice(6)) - 1;
  if (slot >= 0 && slot < hotbarItems.length) setSelectedItem(slot);

  if (!controls.isLocked || inventoryOpen) return;
  keys.add(event.code);
});

window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('wheel', (event) => {
  if (!controls.isLocked || inventoryOpen) return;
  const dir = event.deltaY > 0 ? 1 : -1;
  const next = (selectedIndex + dir + hotbarItems.length) % hotbarItems.length;
  setSelectedItem(next);
}, { passive: true });

function setSelectedItem(index) {
  selectedIndex = index;

  hotbarSlots.forEach((slot, i) => {
    const item = hotbarItems[i] || EMPTY_ITEM;
    slot.classList.toggle('active', i === selectedIndex);
    slot.title = item.label;
    const countText = item.stackable && item.count > 0 ? ` x${item.count}` : '';
    slot.textContent = `${i + 1}\n${item.short}${countText}`;
  });

  const selected = hotbarItems[selectedIndex] || EMPTY_ITEM;
  selectedBlockLabel.textContent = `Tanlangan narsa: ${selected.label}`;
  updateHeldItemModel();
  renderInventory();
}

function clearHeldItemModel() {
  if (!heldMesh) return;
  heldGroup.remove(heldMesh);
  disposeObject(heldMesh);
  heldMesh = null;
}

function disposeObject(root) {
  root.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
  });
}

function createPart(size, pos, rot, mat) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  return mesh;
}

function createHeldModel(item) {
  const root = new THREE.Group();

  if (item.kind === 'block') {
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), blockMaterials[item.id] || blockMaterials.dirt);
    block.rotation.set(0.2, 0.85, -0.1);
    root.add(block);
    return root;
  }

  if (item.id === 'mutton') {
    const meat = createPart([0.2, 0.12, 0.14], [0, 0.02, 0], [0.2, 0.6, -0.15], new THREE.MeshLambertMaterial({ color: 0xb25252 }));
    root.add(meat);
    root.rotation.set(-0.2, -0.4, 0.02);
    return root;
  }

  if (item.id === 'sword') {
    const grip = createPart([0.06, 0.22, 0.06], [0, -0.13, 0], [0, 0, 0], heldMats.axe);
    const guard = createPart([0.22, 0.05, 0.06], [0, -0.01, 0], [0, 0, 0], heldMats.axe);
    const blade = createPart([0.08, 0.46, 0.03], [0, 0.22, 0], [0, 0, 0], heldMats.sword);
    const tip = createPart([0.04, 0.08, 0.03], [0, 0.49, 0], [0, 0, Math.PI / 4], heldMats.sword);
    root.add(grip, guard, blade, tip);
    root.rotation.set(-0.18, -0.48, 0.12);
    return root;
  }

  if (item.id === 'pickaxe') {
    const handle = createPart([0.05, 0.46, 0.05], [0, 0.08, 0], [0, 0, 0], heldMats.axe);
    const head = createPart([0.34, 0.08, 0.06], [0, 0.3, 0], [0, 0, 0], heldMats.pickaxe);
    const toothL = createPart([0.12, 0.06, 0.04], [-0.14, 0.26, 0], [0, 0, 0.6], heldMats.pickaxe);
    const toothR = createPart([0.12, 0.06, 0.04], [0.14, 0.26, 0], [0, 0, -0.6], heldMats.pickaxe);
    root.add(handle, head, toothL, toothR);
    root.rotation.set(-0.16, -0.5, 0.08);
    return root;
  }

  if (item.id === 'axe') {
    const handle = createPart([0.05, 0.46, 0.05], [0, 0.08, 0], [0, 0, 0], heldMats.axe);
    const head = createPart([0.2, 0.2, 0.06], [0.08, 0.28, 0], [0, 0, 0], heldMats.pickaxe);
    const blade = createPart([0.17, 0.12, 0.03], [0.22, 0.28, 0], [0, 0, -0.35], heldMats.pickaxe);
    root.add(handle, head, blade);
    root.rotation.set(-0.16, -0.5, 0.08);
    return root;
  }

  const palm = createPart([0.18, 0.22, 0.18], [0, -0.05, 0], [0, 0, 0], heldMats.hand);
  const fingers = createPart([0.16, 0.09, 0.16], [0, -0.18, 0.02], [0.15, 0, 0], heldMats.hand);
  const thumb = createPart([0.06, 0.1, 0.12], [0.1, -0.08, 0.02], [0, 0, -0.35], heldMats.hand);
  root.add(palm, fingers, thumb);
  root.rotation.set(-0.16, -0.45, -0.05);
  return root;
}

function updateHeldItemModel() {
  clearHeldItemModel();

  const item = hotbarItems[selectedIndex] || EMPTY_ITEM;
  if (!item || item.id === 'empty') return;

  heldMesh = createHeldModel(item);
  heldMesh.position.set(0, -0.08, 0);
  heldGroup.add(heldMesh);
}
function updateHeldItemPose(dt) {
  const baseRotX = -0.2;
  const baseRotY = -0.45;
  const baseRotZ = -0.05;

  if (swingTimer > 0) {
    swingTimer = Math.max(0, swingTimer - dt * 5.8);
  }

  const swing = Math.sin((1 - swingTimer) * Math.PI);
  heldGroup.rotation.x = baseRotX - swing * 0.55;
  heldGroup.rotation.y = baseRotY + swing * 0.35;
  heldGroup.rotation.z = baseRotZ - swing * 0.15;

  heldGroup.position.y = -0.48 + swing * 0.05;
}

function triggerSwing() {
  swingTimer = 1;
}

function renderInventory() {
  if (!inventoryList) return;

  const html = hotbarItems.map((item, i) => {
    const current = item || EMPTY_ITEM;
    const count = current.stackable ? ` x${current.count || 0}` : '';
    return `<div class="inv-item">${i + 1}. ${current.label}${count}</div>`;
  }).join('');

  inventoryList.innerHTML = html;
}

function toggleInventory() {
  inventoryOpen = !inventoryOpen;

  if (inventoryOpen) {
    leftMouseDown = false;
    resetMiningState();
    inventory.style.display = 'block';
    heldGroup.visible = false;
    renderInventory();
    keys.clear();
    start.style.display = 'none';
    if (controls.isLocked) controls.unlock();
  } else {
    inventory.style.display = 'none';
    heldGroup.visible = true;
    tryStartGame();
  }
}

function dropSelectedItem() {
  const item = hotbarItems[selectedIndex];
  if (!item || item.id === 'empty') return;

  const amount = item.stackable ? 1 : item.count;
  spawnDroppedItem(item.id, amount);

  if (item.stackable) {
    item.count = Math.max(0, item.count - 1);
    if (item.count === 0) hotbarItems[selectedIndex] = { ...EMPTY_ITEM };
  } else {
    hotbarItems[selectedIndex] = { ...EMPTY_ITEM };
  }

  setSelectedItem(selectedIndex);
}

setSelectedItem(0);

const player = {
  height: 1.75,
  radius: 0.32,
  onGround: false,
  speed: 6.8,
  sprint: 10.2,
  jump: 8.4,
  gravity: 24,
  fallStartY: 0
};

const health = {
  max: 20,
  current: 20
};

const hunger = {
  max: 20,
  current: 20,
  drainTimer: 0,
  regenTimer: 0,
  starveTimer: 0
};

const blockHardness = {
  dirt: 0.8,
  grass: 0.9,
  sand: 0.7,
  stone: 2.4,
  coalOre: 2.7,
  ironOre: 3.0,
  log: 1.6,
  planks: 1.5,
  leaves: 0.5
};

const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();
const moveVector = new THREE.Vector3();
const forwardVector = new THREE.Vector3();
const rightVector = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
const clock = new THREE.Clock();
let targetBlock = null;
let targetUpdateTimer = 0;
let actionCooldown = 0;
let attackCooldown = 0;
let leftMouseDown = false;
let rightMouseDown = false;
let eatHoldTimer = 0;
let miningTargetId = null;
let miningProgress = 0;

function updateHeartsUI() {
  if (!heartsEl) return;
  const fullHearts = Math.floor(health.current / 2);
  const hasHalf = health.current % 2 === 1;
  let html = '';

  for (let i = 0; i < 10; i++) {
    if (i < fullHearts) html += '♥';
    else if (i === fullHearts && hasHalf) html += '⯨';
    else html += '♡';
  }

  heartsEl.textContent = html;
}

function updateHungerUI() {
  if (!hungerEl) return;
  const full = Math.floor(hunger.current / 2);
  const hasHalf = hunger.current % 2 === 1;
  let html = '';

  for (let i = 0; i < 10; i++) {
    if (i < full) html += '◆';
    else if (i === full && hasHalf) html += '◈';
    else html += '◇';
  }

  hungerEl.textContent = html;
}

function respawnPlayer() {
  const spawnY = getTerrainHeight(0, 0) + 4;
  controls.getObject().position.set(0, spawnY, 0);
  velocity.set(0, 0, 0);
  player.onGround = false;
  player.fallStartY = spawnY;
  health.current = health.max;
  hunger.current = hunger.max;
  hunger.drainTimer = 0;
  hunger.regenTimer = 0;
  hunger.starveTimer = 0;
  updateHeartsUI();
  updateHungerUI();
}

function damagePlayer(amount) {
  if (amount <= 0) return;
  health.current = Math.max(0, health.current - amount);
  updateHeartsUI();
  if (health.current <= 0) respawnPlayer();
}

function updateVitals(dt, moving, sprinting, inWater) {
  const drainRate = sprinting ? 1.8 : (moving ? 0.75 : 0.2);
  hunger.drainTimer += dt * drainRate;

  if (hunger.drainTimer >= (inWater ? 20 : 26)) {
    hunger.drainTimer = 0;
    hunger.current = Math.max(0, hunger.current - 1);
    updateHungerUI();
  }

  if (hunger.current >= 14 && health.current < health.max) {
    hunger.regenTimer += dt;
    if (hunger.regenTimer >= 7) {
      hunger.regenTimer = 0;
      health.current = Math.min(health.max, health.current + 1);
      updateHeartsUI();
    }
  } else {
    hunger.regenTimer = 0;
  }

  if (hunger.current === 0) {
    hunger.starveTimer += dt;
    if (hunger.starveTimer >= 4) {
      hunger.starveTimer = 0;
      damagePlayer(1);
    }
  } else {
    hunger.starveTimer = 0;
  }
}

function resetMiningState() {
  miningTargetId = null;
  miningProgress = 0;
}

respawnPlayer();

function collides(pos) {
  const minX = Math.floor(pos.x - player.radius);
  const maxX = Math.floor(pos.x + player.radius);
  const minY = Math.floor(pos.y - player.height);
  const maxY = Math.floor(pos.y + 0.05);
  const minZ = Math.floor(pos.z - player.radius);
  const maxZ = Math.floor(pos.z + player.radius);

  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        const hit = blocks.get(key(x, y, z));
        if (hit && hit.userData.solid) return true;
      }
    }
  }

  return false;
}

function isPlayerInWater(pos) {
  const checkY = [Math.floor(pos.y - 1.2), Math.floor(pos.y - 0.2)];
  const gx = Math.floor(pos.x);
  const gz = Math.floor(pos.z);

  for (const gy of checkY) {
    const cell = blocks.get(key(gx, gy, gz));
    if (cell && cell.userData.grid.type === 'water') return true;
  }

  return false;
}

function stepPhysics(dt) {
  const obj = controls.getObject();
  direction.set(0, 0, 0);
  const wasOnGround = player.onGround;
  const inWater = isPlayerInWater(obj.position);

  const movingForward = keys.has('KeyW');
  const movingBack = keys.has('KeyS');
  const movingLeft = keys.has('KeyA');
  const movingRight = keys.has('KeyD');

  direction.z = Number(movingForward) - Number(movingBack);
  direction.x = Number(movingRight) - Number(movingLeft);

  forwardVector.set(0, 0, -1).applyQuaternion(obj.quaternion);
  forwardVector.y = 0;
  if (forwardVector.lengthSq() > 0) forwardVector.normalize();

  rightVector.set(1, 0, 0).applyQuaternion(obj.quaternion);
  rightVector.y = 0;
  if (rightVector.lengthSq() > 0) rightVector.normalize();

  moveVector.copy(forwardVector).multiplyScalar(direction.z).addScaledVector(rightVector, direction.x);
  if (moveVector.lengthSq() > 1) moveVector.normalize();

  const sprinting = keys.has('ShiftLeft') && !inWater;
  const speed = (sprinting ? player.sprint : player.speed) * (inWater ? 0.45 : 1);
  velocity.x = moveVector.x * speed;
  velocity.z = moveVector.z * speed;
  velocity.y -= player.gravity * (inWater ? 0.28 : 1) * dt;

  if (inWater) {
    velocity.y += 6.0 * dt;
    if (keys.has('Space')) velocity.y = 3.8;
  } else if (player.onGround && keys.has('Space')) {
    velocity.y = player.jump;
    player.onGround = false;
    player.fallStartY = obj.position.y;
  }

  const next = obj.position.clone();

  next.x += velocity.x * dt;
  if (!collides(next)) obj.position.x = next.x;
  else velocity.x = 0;

  next.copy(obj.position);
  next.z += velocity.z * dt;
  if (!collides(next)) obj.position.z = next.z;
  else velocity.z = 0;

  next.copy(obj.position);
  next.y += velocity.y * dt;

  if (!collides(next)) {
    obj.position.y = next.y;
    if (wasOnGround && velocity.y <= 0) player.fallStartY = obj.position.y;
    player.onGround = false;
  } else {
    if (velocity.y < 0) {
      player.onGround = true;
      if (!wasOnGround && !inWater) {
        const fallDistance = player.fallStartY - obj.position.y;
        const damage = Math.max(0, Math.floor(fallDistance - 3));
        damagePlayer(damage);
      }
    }
    velocity.y = 0;
  }

  ensureWorldAroundPlayer(obj.position);

  if (obj.position.y < -20) {
    damagePlayer(health.max);
  }

  const moving = moveVector.lengthSq() > 0.01;
  updateVitals(dt, moving, sprinting, inWater);
}

function updateTarget() {
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  raycaster.far = interactDistance;

  const hits = raycaster.intersectObjects(blockObjects, false);
  if (!hits.length) {
    targetBlock = null;
    targetOutline.visible = false;
    return;
  }

  const hit = hits[0];
  const grid = hit.object.userData.grid;
  if (!grid) {
    targetBlock = null;
    targetOutline.visible = false;
    return;
  }

  targetBlock = hit;
  targetOutline.visible = true;
  targetOutline.position.set(grid.x + 0.5, grid.y + 0.5, grid.z + 0.5);
}

function getItemPowerOnBlock(item, blockType) {
  if (!item || item.id === 'empty') return 0;

  let power = item.power || 1;
  if (item.goodFor && item.goodFor.includes(blockType)) power += 1.0;
  return power;
}

function getActionCooldown(item) {
  return item && item.cooldown ? item.cooldown : 0.2;
}

function processRightAction(dt) {
  if (!rightMouseDown || !controls.isLocked || inventoryOpen) {
    eatHoldTimer = 0;
    return;
  }

  const item = hotbarItems[selectedIndex] || EMPTY_ITEM;

  if (item.kind === 'food') {
    eatHoldTimer += dt;
    if (eatHoldTimer >= 2.5) {
      consumeSelectedFood();
      eatHoldTimer = 0;
    }
    return;
  }

  eatHoldTimer = 0;

  if (actionCooldown > 0) return;
  updateTarget();
  placeBlock();
  actionCooldown = getActionCooldown(item);
}

function placeBlock() {
  const item = hotbarItems[selectedIndex] || EMPTY_ITEM;
  triggerSwing();

  if (item.kind !== 'block' || !targetBlock) return false;
  if (item.stackable && item.count <= 0) return false;

  const grid = targetBlock.object.userData.grid;
  if (!grid) return false;

  const normal = targetBlock.face.normal;
  const x = grid.x + normal.x;
  const y = grid.y + normal.y;
  const z = grid.z + normal.z;

  if (y < 0) return false;

  const objPos = controls.getObject().position;
  const insidePlayer =
    x + 0.5 > objPos.x - player.radius &&
    x + 0.5 < objPos.x + player.radius &&
    y + 1 > objPos.y - player.height &&
    y < objPos.y + 0.2 &&
    z + 0.5 > objPos.z - player.radius &&
    z + 0.5 < objPos.z + player.radius;

  if (insidePlayer) return false;

  addBlock(x, y, z, item.id);

  if (item.stackable) {
    item.count = Math.max(0, item.count - 1);
    if (item.count === 0) hotbarItems[selectedIndex] = { ...EMPTY_ITEM };
    setSelectedItem(selectedIndex);
  }

  return true;
}

function processMining(dt) {
  if (!leftMouseDown || !controls.isLocked || inventoryOpen) return;

  updateTarget();
  if (!targetBlock) {
    resetMiningState();
    return;
  }

  const item = hotbarItems[selectedIndex] || EMPTY_ITEM;
  if (!item.canBreak) {
    resetMiningState();
    return;
  }

  const grid = targetBlock.object.userData.grid;
  if (!grid || grid.y <= 0 || grid.type === 'water') {
    resetMiningState();
    return;
  }

  const id = key(grid.x, grid.y, grid.z);
  if (miningTargetId !== id) {
    miningTargetId = id;
    miningProgress = 0;
  }

  const hardness = blockHardness[grid.type] || 1.2;
  const power = getItemPowerOnBlock(item, grid.type);
  miningProgress += dt * (power / hardness);

  if (swingTimer <= 0.15) triggerSwing();

  if (miningProgress >= 1) {
    removeBlock(grid.x, grid.y, grid.z);
    resetMiningState();
    targetOutline.visible = false;
    targetBlock = null;
  }
}

window.addEventListener('mousedown', (event) => {
  if (!controls.isLocked || inventoryOpen) return;

  if (event.button === 0) {
    if (attackCooldown <= 0 && tryAttackSheep()) {
      attackCooldown = getActionCooldown(hotbarItems[selectedIndex] || EMPTY_ITEM);
      return;
    }

    leftMouseDown = true;
    triggerSwing();
  }

  if (event.button === 2) {
    rightMouseDown = true;
  }
});

window.addEventListener('mouseup', (event) => {
  if (event.button === 0) {
    leftMouseDown = false;
    resetMiningState();
  }

  if (event.button === 2) {
    rightMouseDown = false;
    eatHoldTimer = 0;
  }
});

window.addEventListener('blur', () => {
  leftMouseDown = false;
  rightMouseDown = false;
  eatHoldTimer = 0;
  resetMiningState();
});

window.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
  const dt = Math.min(clock.getDelta(), 0.033);

  updateHeldItemPose(dt);

  if (controls.isLocked && !inventoryOpen) {
    stepPhysics(dt);
    processMining(dt);
    processRightAction(dt);
    updateDroppedItems(dt);

    actionCooldown = Math.max(0, actionCooldown - dt);
    attackCooldown = Math.max(0, attackCooldown - dt);

    targetUpdateTimer += dt;
    if (targetUpdateTimer >= 0.05) {
      targetUpdateTimer = 0;
      updateTarget();
    }
  }

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
animate();

function createColorTexture(color, speckles = 40) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');

  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);

  for (let i = 0; i < speckles; i++) {
    const alpha = Math.random() * 0.16;
    ctx.fillStyle = `rgba(0,0,0,${alpha})`;
    ctx.fillRect(Math.random() * 32, Math.random() * 32, 2, 2);
  }

  const texture = new THREE.CanvasTexture(c);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  return texture;
}

function createGrassSideTexture(grassColor, dirtColor) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');

  ctx.fillStyle = dirtColor;
  ctx.fillRect(0, 0, 32, 32);

  ctx.fillStyle = grassColor;
  ctx.fillRect(0, 0, 32, 7);

  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`;
    ctx.fillRect(Math.random() * 32, Math.random() * 32, 2, 2);
  }

  const texture = new THREE.CanvasTexture(c);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  return texture;
}

function createPlankTexture(baseColor) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 32, 32);

  ctx.strokeStyle = 'rgba(80,50,20,0.35)';
  for (let y = 4; y <= 28; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(32, y);
    ctx.stroke();
  }

  for (let i = 0; i < 35; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`;
    ctx.fillRect(Math.random() * 32, Math.random() * 32, 2, 2);
  }

  const texture = new THREE.CanvasTexture(c);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  return texture;
}

function createWoodTexture(baseColor) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 32, 32);

  ctx.fillStyle = 'rgba(70,40,18,0.35)';
  for (let x = 2; x <= 30; x += 4) {
    ctx.fillRect(x, 0, 1, 32);
  }

  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.09})`;
    ctx.fillRect(Math.random() * 32, Math.random() * 32, 2, 2);
  }

  const texture = new THREE.CanvasTexture(c);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  return texture;
}

function createWoodTopTexture(baseColor) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 32, 32);

  ctx.strokeStyle = 'rgba(45,25,12,0.45)';
  for (let i = 2; i < 16; i += 3) {
    ctx.strokeRect(16 - i, 16 - i, i * 2, i * 2);
  }

  const texture = new THREE.CanvasTexture(c);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  return texture;
}

function createLeafTexture(color) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');

  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 32, 32);

  for (let i = 0; i < 72; i++) {
    const alpha = 0.15 + Math.random() * 0.2;
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.fillRect(Math.random() * 32, Math.random() * 32, 1, 1);
  }

  for (let i = 0; i < 34; i++) {
    const alpha = 0.08 + Math.random() * 0.18;
    ctx.fillStyle = `rgba(0,0,0,${alpha})`;
    ctx.fillRect(Math.random() * 32, Math.random() * 32, 2, 2);
  }

  const texture = new THREE.CanvasTexture(c);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  return texture;
}














function createWaterTexture(baseColor) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 32, 32);

  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  for (let y = 2; y < 32; y += 6) {
    ctx.fillRect(0, y, 32, 1);
  }

  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.08 + Math.random() * 0.2})`;
    ctx.fillRect(Math.random() * 32, Math.random() * 32, 2, 2);
  }

  const texture = new THREE.CanvasTexture(c);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  return texture;
}










function createOreTexture(stoneColor, oreColor) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');

  ctx.fillStyle = stoneColor;
  ctx.fillRect(0, 0, 32, 32);

  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = oreColor;
    const x = Math.floor(Math.random() * 30);
    const y = Math.floor(Math.random() * 30);
    ctx.fillRect(x, y, 2, 2);
  }

  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.15})`;
    ctx.fillRect(Math.random() * 32, Math.random() * 32, 2, 2);
  }

  const texture = new THREE.CanvasTexture(c);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  return texture;
}





