import * as THREE from 'three';
import { POC_CAST } from './castManifest.js';
import { createLowPolyCastStandIn } from './ps1CastMaterial.js';

/**
 * Mounts a lightweight Three.js PS1-style third-person board POC into `container`.
 * Accepts optional `{ onSelect, onStateChange }` callbacks.
 * Returns `{ dispose, setActiveIndex, setCameraMode, resetCamera, stepCharacter, getState }`.
 */
export function mountPs1ThirdPersonPoc(container, options = {}) {
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x12191c);
  scene.fog = new THREE.FogExp2(0x12191c, 0.035);

  // Low-res internal render target for PS1 pixelation
  const lowResScale = 0.35;
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(1);
  renderer.setSize(
    Math.max(1, Math.floor(width * lowResScale)),
    Math.max(1, Math.floor(height * lowResScale)),
    false
  );
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.imageRendering = 'pixelated';
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 120);

  // Moody board lighting
  scene.add(new THREE.AmbientLight(0x6d7d8a, 1.1));
  const dirLight = new THREE.DirectionalLight(0xfff0d4, 1.35);
  dirLight.position.set(8, 14, 10);
  scene.add(dirLight);

  // Gridded board floor
  const boardSize = 24;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(boardSize, 0.6, boardSize),
    new THREE.MeshLambertMaterial({ color: 0x26312a, flatShading: true })
  );
  board.position.y = -0.3;
  scene.add(board);

  const grid = new THREE.GridHelper(boardSize, 12, 0x5c735b, 0x354539);
  grid.position.y = 0.01;
  scene.add(grid);

  // Spawn all 6 cast stand-ins in a semicircle on the board
  const spawnPositions = POC_CAST.map((_, idx) => {
    const angle = (idx / (POC_CAST.length - 1) - 0.5) * Math.PI * 0.85;
    const radius = 7.5;
    return new THREE.Vector3(Math.sin(angle) * radius, 0, -Math.cos(angle) * radius + 3);
  });

  const castMeshes = POC_CAST.map((character, idx) => {
    const mesh = createLowPolyCastStandIn(character);
    mesh.position.copy(spawnPositions[idx]);
    mesh.lookAt(0, 0, 5);
    scene.add(mesh);
    return mesh;
  });

  // Ground selection ring for the active cast member
  const ringGeo = new THREE.RingGeometry(0.95, 1.18, 14);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xe7e2c8,
    side: THREE.DoubleSide,
  });
  const activeRing = new THREE.Mesh(ringGeo, ringMat);
  activeRing.position.y = 0.04;
  scene.add(activeRing);

  let activeIndex = 0;
  let cameraMode = 'follow'; // 'follow' | 'spectator'
  let yaw = 0;
  let pitch = 0.42;
  let spectatorYaw = 0.45;
  let spectatorPitch = 0.68;

  const getState = () => ({
    activeIndex,
    character: POC_CAST[activeIndex],
    cameraMode,
  });

  const emitState = () => {
    const character = POC_CAST[activeIndex];
    activeRing.material.color.setHex(character.accentColor);
    if (typeof options.onSelect === 'function') {
      options.onSelect(activeIndex, character);
    }
    if (typeof options.onStateChange === 'function') {
      options.onStateChange(getState());
    }
  };

  const setActiveIndex = (idx) => {
    activeIndex = Math.max(0, Math.min(POC_CAST.length - 1, Number(idx) || 0));
    emitState();
  };

  const setCameraMode = (mode) => {
    cameraMode = mode === 'spectator' ? 'spectator' : 'follow';
    emitState();
  };

  const resetCamera = () => {
    if (cameraMode === 'spectator') {
      spectatorYaw = 0.45;
      spectatorPitch = 0.68;
    } else {
      yaw = 0;
      pitch = 0.42;
    }
    emitState();
  };

  const halfBoard = boardSize * 0.5 - 1.2;

  const stepCharacter = (dx = 0, dz = 1.5) => {
    const active = castMeshes[activeIndex];
    active.position.x = THREE.MathUtils.clamp(active.position.x + dx, -halfBoard, halfBoard);
    active.position.z = THREE.MathUtils.clamp(active.position.z + dz, -halfBoard, halfBoard);
    if (dx !== 0 || dz !== 0) {
      active.rotation.y = Math.atan2(dx, dz);
    }
  };

  const respawnAll = () => {
    castMeshes.forEach((mesh, i) => {
      mesh.position.copy(spawnPositions[i]);
      mesh.lookAt(0, 0, 5);
    });
  };

  emitState();

  const keys = new Set();
  let isDragging = false;
  let lastX = 0;
  let lastY = 0;

  const onKeyDown = (e) => {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    keys.add(k);
    if (e.key >= '1' && e.key <= '6') {
      setActiveIndex(Number(e.key) - 1);
    } else if (k === 'c') {
      setCameraMode(cameraMode === 'follow' ? 'spectator' : 'follow');
    } else if (k === 'r') {
      resetCamera();
    } else if (k === ' ') {
      e.preventDefault();
      const active = castMeshes[activeIndex];
      const fwdX = Math.sin(active.rotation.y) * 1.5;
      const fwdZ = Math.cos(active.rotation.y) * 1.5;
      stepCharacter(fwdX, fwdZ);
    }
  };
  const onKeyUp = (e) => keys.delete(e.key.toLowerCase());

  const onPointerDown = (e) => {
    isDragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onPointerMove = (e) => {
    if (!isDragging) return;
    const dx = (e.clientX - lastX) * 0.008;
    const dy = (e.clientY - lastY) * 0.006;
    if (cameraMode === 'spectator') {
      spectatorYaw -= dx;
      spectatorPitch = THREE.MathUtils.clamp(spectatorPitch + dy, 0.25, 1.35);
    } else {
      yaw -= dx;
      pitch = THREE.MathUtils.clamp(pitch + dy, 0.15, 1.15);
    }
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onPointerUp = () => {
    isDragging = false;
  };

  const onResize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(
      Math.max(1, Math.floor(w * lowResScale)),
      Math.max(1, Math.floor(h * lowResScale)),
      false
    );
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('resize', onResize);

  let rafId = 0;
  let prevTime = performance.now();
  const moveSpeed = 6.5;

  const tick = (now) => {
    const dt = Math.min(0.05, (now - prevTime) / 1000);
    prevTime = now;

    const active = castMeshes[activeIndex];
    const basisYaw = cameraMode === 'spectator' ? spectatorYaw : yaw;
    const forward = new THREE.Vector3(-Math.sin(basisYaw), 0, -Math.cos(basisYaw));
    const right = new THREE.Vector3(Math.cos(basisYaw), 0, -Math.sin(basisYaw));
    const move = new THREE.Vector3();

    if (keys.has('w') || keys.has('arrowup')) move.add(forward);
    if (keys.has('s') || keys.has('arrowdown')) move.sub(forward);
    if (keys.has('d') || keys.has('arrowright')) move.add(right);
    if (keys.has('a') || keys.has('arrowleft')) move.sub(right);

    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(moveSpeed * dt);
      active.position.x = THREE.MathUtils.clamp(active.position.x + move.x, -halfBoard, halfBoard);
      active.position.z = THREE.MathUtils.clamp(active.position.z + move.z, -halfBoard, halfBoard);
      active.rotation.y = Math.atan2(move.x, move.z);
    }

    // Subtle idle bob on all cast stand-ins
    castMeshes.forEach((mesh, i) => {
      mesh.position.y = Math.sin(now * 0.003 + i) * 0.06;
    });

    activeRing.position.x = active.position.x;
    activeRing.position.z = active.position.z;

    if (cameraMode === 'spectator') {
      const dist = 16.5;
      const specPos = new THREE.Vector3(
        Math.sin(spectatorYaw) * Math.cos(spectatorPitch) * dist,
        Math.sin(spectatorPitch) * dist + 1.5,
        Math.cos(spectatorYaw) * Math.cos(spectatorPitch) * dist
      );
      camera.position.lerp(specPos, 0.12);
      camera.lookAt(0, 1.0, 1.5);
    } else {
      const distance = 6.5;
      const camOffset = new THREE.Vector3(
        Math.sin(yaw) * Math.cos(pitch) * distance,
        Math.sin(pitch) * distance + 1.4,
        Math.cos(yaw) * Math.cos(pitch) * distance
      );
      camera.position.lerp(active.position.clone().add(camOffset), 0.14);
      camera.lookAt(active.position.x, active.position.y + 1.4, active.position.z);
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);

  const dispose = () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    renderer.domElement.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('resize', onResize);
    ringGeo.dispose();
    ringMat.dispose();
    renderer.dispose();
  };

  return { dispose, setActiveIndex, setCameraMode, resetCamera, stepCharacter, respawnAll, getState };
}
