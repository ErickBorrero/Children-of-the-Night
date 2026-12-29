import * as THREE from 'three';

/**
 * Loads a 2D Google Flow cast texture configured for a crunchy PS1 look.
 * Falls back to a procedural canvas texture if the image hasn't been placed yet.
 */
export function loadPs1CastTexture(url, fallbackLabel = 'CAST') {
  const loader = new THREE.TextureLoader();
  const texture = loader.load(
    url,
    (loaded) => {
      loaded.needsUpdate = true;
    },
    undefined,
    () => {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#243028';
      ctx.fillRect(0, 0, 64, 64);
      ctx.strokeStyle = '#9db37a';
      ctx.strokeRect(2, 2, 60, 60);
      ctx.fillStyle = '#e7e2c8';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(fallbackLabel, 8, 36);
      texture.image = canvas;
      texture.needsUpdate = true;
    }
  );

  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

/**
 * Builds a chunky low-poly stand-in character with a mapped mask/body plate,
 * torso, cloak skirt, and optional emissive charm/lantern.
 */
export function createLowPolyCastStandIn(character) {
  const group = new THREE.Group();
  group.name = `cast-${character.id}`;

  const tex = loadPs1CastTexture(character.file, character.id);
  const bodyMat = new THREE.MeshLambertMaterial({
    map: tex,
    flatShading: true,
  });

  // Chunky torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 1.05, 7), bodyMat);
  torso.position.y = 0.95;
  torso.castShadow = true;
  group.add(torso);

  // Jagged low-poly cloak
  const cloakMat = new THREE.MeshLambertMaterial({
    color: 0x3b4236,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.0, 7, 1, true), cloakMat);
  cloak.position.y = 1.05;
  cloak.castShadow = true;
  group.add(cloak);

  // Head / mask block
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), bodyMat);
  head.position.y = 1.82;
  head.castShadow = true;
  group.add(head);

  // Front art card so the 2D Google Flow face/mask is immediately readable in POC
  const cardGeo = new THREE.PlaneGeometry(1.15, 1.15);
  const cardMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: false,
  });
  const frontCard = new THREE.Mesh(cardGeo, cardMat);
  frontCard.position.set(0, 1.35, 0.56);
  group.add(frontCard);

  // Emissive charm / lantern accent
  const accentMat = new THREE.MeshBasicMaterial({ color: character.accentColor });
  const accent = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), accentMat);
  accent.position.set(0.55, 0.85, 0.45);
  group.add(accent);

  return group;
}
