import * as THREE from 'three';
import { createAdBoardTexture, createNetTexture, createPitchTexture } from './textures';
import { LightingMode, PITCH_CONFIG, StadiumTheme } from './types';

export interface BuiltStadium {
  group: THREE.Group;
  crowdMesh: THREE.InstancedMesh;
  crowdBaseMatrices: THREE.Matrix4[];
  crowdPhases: number[];
  adBoardMat: THREE.MeshStandardMaterial;
  flags: THREE.Mesh[];
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  floodlightMaterials: THREE.MeshBasicMaterial[];
  skyMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

/**
 * Builds one of the 3 full architectural 3D stadiums with instanced crowd, goal nets,
 * LED perimeter boards, day/night lighting rigs, and corner flags.
 */
export function buildStadium(
  scene: THREE.Scene,
  theme: StadiumTheme,
  lighting: LightingMode,
  maxAnisotropy: number,
  adText = 'GOAL FIGHT'
): BuiltStadium {
  const group = new THREE.Group();
  const { halfLength, halfWidth, goalWidth, goalHeight, goalDepth } = PITCH_CONFIG;
  const disposables: { dispose: () => void }[] = [];

  // 1. Sky Dome
  const skyGeo = new THREE.SphereGeometry(120, 24, 16);
  const skyMat = new THREE.MeshBasicMaterial({
    color: lighting === 'night' ? 0x091122 : 0x5ba3e8,
    side: THREE.BackSide,
    fog: false,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  group.add(sky);
  disposables.push(skyGeo, skyMat);

  // 2. Ground Apron / Surround Track
  const apronGeo = new THREE.PlaneGeometry(140, 110);
  const apronMat = new THREE.MeshStandardMaterial({
    color: theme === 'closed_dome' ? 0x111827 : theme === 'championship' ? 0x172536 : 0x1b2b20,
    roughness: 0.9,
    metalness: 0.05,
  });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.05;
  apron.receiveShadow = true;
  group.add(apron);
  disposables.push(apronGeo, apronMat);

  // 3. Playable Pitch Surface (striped mowed turf + crisp lines)
  const pitchTex = createPitchTexture(theme, maxAnisotropy);
  const pitchGeo = new THREE.PlaneGeometry(halfLength * 2 + 4, halfWidth * 2 + 4);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: pitchTex,
    roughness: theme === 'closed_dome' ? 0.55 : 0.88,
    metalness: theme === 'closed_dome' ? 0.12 : 0.02,
  });
  const pitch = new THREE.Mesh(pitchGeo, pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  group.add(pitch);
  disposables.push(pitchGeo, pitchMat, pitchTex);

  // 4. Goals (extruded metallic posts + cross-woven translucent nets)
  const netTex = createNetTexture();
  const postMat = new THREE.MeshStandardMaterial({
    color: theme === 'championship' ? 0xfbbf24 : 0xf1f5f9,
    roughness: 0.2,
    metalness: 0.85,
  });
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    roughness: 0.9,
    depthWrite: false,
  });
  disposables.push(netTex, postMat, netMat);

  const halfGoal = goalWidth / 2;
  for (const side of [-1, 1]) {
    const gGroup = new THREE.Group();
    const gx = side * halfLength;
    gGroup.position.set(gx, 0, 0);

    // Front uprights
    const postGeo = new THREE.CylinderGeometry(0.11, 0.11, goalHeight, 12);
    const p1 = new THREE.Mesh(postGeo, postMat);
    p1.position.set(0, goalHeight / 2, -halfGoal);
    p1.castShadow = true;
    const p2 = new THREE.Mesh(postGeo, postMat);
    p2.position.set(0, goalHeight / 2, halfGoal);
    p2.castShadow = true;

    // Crossbar
    const barGeo = new THREE.CylinderGeometry(0.11, 0.11, goalWidth + 0.2, 12);
    const bar = new THREE.Mesh(barGeo, postMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0, goalHeight, 0);
    bar.castShadow = true;

    // Back frame bars
    const b1 = new THREE.Mesh(postGeo, postMat);
    b1.position.set(side * goalDepth, goalHeight / 2, -halfGoal);
    const b2 = new THREE.Mesh(postGeo, postMat);
    b2.position.set(side * goalDepth, goalHeight / 2, halfGoal);
    const backBar = new THREE.Mesh(barGeo, postMat);
    backBar.rotation.x = Math.PI / 2;
    backBar.position.set(side * goalDepth, goalHeight, 0);

    // Net panels
    const backNetGeo = new THREE.PlaneGeometry(goalWidth, goalHeight);
    const backNet = new THREE.Mesh(backNetGeo, netMat);
    backNet.rotation.y = Math.PI / 2;
    backNet.position.set(side * goalDepth, goalHeight / 2, 0);

    const sideNetGeo = new THREE.PlaneGeometry(goalDepth, goalHeight);
    const leftNet = new THREE.Mesh(sideNetGeo, netMat);
    leftNet.position.set(side * (goalDepth / 2), goalHeight / 2, -halfGoal);
    const rightNet = new THREE.Mesh(sideNetGeo, netMat);
    rightNet.position.set(side * (goalDepth / 2), goalHeight / 2, halfGoal);

    const topNetGeo = new THREE.PlaneGeometry(goalDepth, goalWidth);
    const topNet = new THREE.Mesh(topNetGeo, netMat);
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(side * (goalDepth / 2), goalHeight, 0);

    gGroup.add(p1, p2, bar, b1, b2, backBar, backNet, leftNet, rightNet, topNet);
    group.add(gGroup);
    disposables.push(postGeo, barGeo, backNetGeo, sideNetGeo, topNetGeo);
  }

  // 5. LED Perimeter Ad Boards
  const adTex = createAdBoardTexture(adText, theme, maxAnisotropy);
  const adBoardMat = new THREE.MeshStandardMaterial({
    map: adTex,
    emissive: new THREE.Color(theme === 'closed_dome' ? 0x0ea5e9 : 0xf59e0b),
    emissiveMap: adTex,
    emissiveIntensity: lighting === 'night' ? 0.55 : 0.2,
    roughness: 0.4,
    metalness: 0.2,
  });
  const adLongGeo = new THREE.BoxGeometry(halfLength * 2 + 5, 1.05, 0.3);
  const adNorth = new THREE.Mesh(adLongGeo, adBoardMat);
  adNorth.position.set(0, 0.52, -(halfWidth + 2.3));
  const adSouth = new THREE.Mesh(adLongGeo, adBoardMat);
  adSouth.position.set(0, 0.52, halfWidth + 2.3);
  group.add(adNorth, adSouth);
  disposables.push(adTex, adBoardMat, adLongGeo);

  // 6. Enclosed Dome Glass Rebound Walls (for Closed Dome Arena)
  if (theme === 'closed_dome') {
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      roughness: 0.08,
      metalness: 0.4,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const wallLong = new THREE.PlaneGeometry(halfLength * 2 + 2, 4.2);
    const wN = new THREE.Mesh(wallLong, glassMat);
    wN.position.set(0, 2.2, -(halfWidth + 0.15));
    const wS = new THREE.Mesh(wallLong, glassMat);
    wS.position.set(0, 2.2, halfWidth + 0.15);
    group.add(wN, wS);

    // Ribbed steel roof arches
    const archMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.28 });
    for (let i = -3; i <= 3; i++) {
      const archGeo = new THREE.TorusGeometry(20, 0.42, 8, 28, Math.PI);
      const arch = new THREE.Mesh(archGeo, archMat);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(i * 6.5, 0, 0);
      group.add(arch);
      disposables.push(archGeo);
    }
    disposables.push(glassMat, wallLong, archMat);
  }

  // 7. Grandstands & Tiered Seating
  const concreteMat = new THREE.MeshStandardMaterial({
    color: theme === 'championship' ? 0x1e293b : 0x263241,
    roughness: 0.85,
    metalness: 0.12,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: theme === 'championship' ? 0xd97706 : 0x334155,
    roughness: theme === 'championship' ? 0.3 : 0.6,
    metalness: theme === 'championship' ? 0.7 : 0.35,
  });
  disposables.push(concreteMat, roofMat);

  // North & South tiered stands
  const tierCount = theme === 'championship' ? 4 : 3;
  for (const side of [-1, 1]) {
    for (let t = 0; t < tierCount; t++) {
      const standGeo = new THREE.BoxGeometry(halfLength * 2 + 12, 1.8 + t * 0.4, 3.2);
      const stand = new THREE.Mesh(standGeo, concreteMat);
      stand.position.set(0, 1.0 + t * 1.9, side * (halfWidth + 5.2 + t * 3.1));
      stand.receiveShadow = true;
      group.add(stand);
      disposables.push(standGeo);
    }
    // Overhang stadium canopy roof
    const canopyGeo = new THREE.BoxGeometry(halfLength * 2 + 14, 0.45, 7.5);
    const canopy = new THREE.Mesh(canopyGeo, roofMat);
    canopy.position.set(0, 4.2 + tierCount * 2.1, side * (halfWidth + 5.0 + (tierCount - 1) * 2.8));
    canopy.rotation.x = side * 0.16;
    group.add(canopy);
    disposables.push(canopyGeo);
  }

  // East & West stands behind goals
  for (const side of [-1, 1]) {
    for (let t = 0; t < 2; t++) {
      const standGeo = new THREE.BoxGeometry(3.2, 2.0 + t * 0.4, halfWidth * 2 + 10);
      const stand = new THREE.Mesh(standGeo, concreteMat);
      stand.position.set(side * (halfLength + 6.5 + t * 3.2), 1.0 + t * 2.0, 0);
      group.add(stand);
      disposables.push(standGeo);
    }
  }

  // 8. Instanced Animated Crowd Spectators (high visual density, low draw call cost!)
  const crowdCoords: { x: number; y: number; z: number; yaw: number }[] = [];
  for (const side of [-1, 1]) {
    for (let t = 0; t < tierCount; t++) {
      const z = side * (halfWidth + 5.2 + t * 3.1);
      const y = 2.2 + t * 1.9;
      for (let x = -halfLength - 3; x <= halfLength + 3; x += 2.2) {
        crowdCoords.push({
          x: x + (Math.random() - 0.5) * 0.9,
          y,
          z: z + (Math.random() - 0.5) * 0.8,
          yaw: side === -1 ? 0 : Math.PI,
        });
      }
    }
  }
  for (const side of [-1, 1]) {
    for (let t = 0; t < 2; t++) {
      const x = side * (halfLength + 6.5 + t * 3.2);
      const y = 2.2 + t * 2.0;
      for (let z = -halfWidth - 2; z <= halfWidth + 2; z += 2.4) {
        crowdCoords.push({
          x: x + (Math.random() - 0.5) * 0.7,
          y,
          z: z + (Math.random() - 0.5) * 0.8,
          yaw: side === -1 ? Math.PI / 2 : -Math.PI / 2,
        });
      }
    }
  }

  const fanGeo = new THREE.CapsuleGeometry(0.28, 0.58, 4, 6);
  const fanMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 });
  const crowdMesh = new THREE.InstancedMesh(fanGeo, fanMat, crowdCoords.length);
  const crowdBaseMatrices: THREE.Matrix4[] = [];
  const crowdPhases: number[] = [];
  const palette = [0xef4444, 0xf59e0b, 0x38bdf8, 0xf8fafc, 0x22c55e, 0xea580c, 0x64748b];
  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();

  crowdCoords.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.yaw, 0);
    const sc = 0.88 + Math.random() * 0.24;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(idx, dummy.matrix);
    crowdBaseMatrices.push(dummy.matrix.clone());
    crowdPhases.push(Math.random() * Math.PI * 2);
    cColor.setHex(palette[idx % palette.length]);
    crowdMesh.setColorAt(idx, cColor);
  });
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  group.add(crowdMesh);
  disposables.push(fanGeo, fanMat);

  // 9. Floodlight Towers (Open-Air Stadiums)
  const floodlightMaterials: THREE.MeshBasicMaterial[] = [];
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.35 });
  disposables.push(pylonMat);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * (halfLength + 10);
      const pz = sz * (halfWidth + 8);
      const poleGeo = new THREE.CylinderGeometry(0.28, 0.44, 18, 8);
      const pole = new THREE.Mesh(poleGeo, pylonMat);
      pole.position.set(px, 9, pz);
      group.add(pole);

      const panelMat = new THREE.MeshBasicMaterial({
        color: lighting === 'night' ? 0xfff8db : 0xcbd5e1,
      });
      floodlightMaterials.push(panelMat);
      const panelGeo = new THREE.BoxGeometry(3.8, 1.5, 0.5);
      const panel = new THREE.Mesh(panelGeo, panelMat);
      panel.position.set(px, 18, pz);
      panel.lookAt(0, 0, 0);
      group.add(panel);
      disposables.push(poleGeo, panelGeo, panelMat);
    }
  }

  // 10. Corner Flags
  const flags: THREE.Mesh[] = [];
  const flagPoleGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.35, 6);
  const flagClothGeo = new THREE.PlaneGeometry(0.55, 0.32);
  const flagClothMat = new THREE.MeshStandardMaterial({
    color: theme === 'championship' ? 0xf59e0b : 0xef4444,
    side: THREE.DoubleSide,
    roughness: 0.8,
  });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pole = new THREE.Mesh(flagPoleGeo, postMat);
      pole.position.set(sx * halfLength, 0.68, sz * halfWidth);
      const cloth = new THREE.Mesh(flagClothGeo, flagClothMat);
      cloth.position.set(sx * halfLength + 0.28, 1.2, sz * halfWidth);
      group.add(pole, cloth);
      flags.push(cloth);
    }
  }
  disposables.push(flagPoleGeo, flagClothGeo, flagClothMat);

  // 11. Balanced 3-Point Stadium Lighting Rig
  const hemiLight = new THREE.HemisphereLight(
    lighting === 'night' ? 0x5c7ea8 : 0xbae6fd,
    lighting === 'night' ? 0x1e293b : 0x3b6e35,
    lighting === 'night' ? 0.72 : 0.95
  );
  group.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(
    lighting === 'night' ? 0xfff3d1 : 0xfff6e0,
    lighting === 'night' ? 1.85 : 2.15
  );
  keyLight.position.set(16, 28, 18);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.left = -26;
  keyLight.shadow.camera.right = 26;
  keyLight.shadow.camera.top = 20;
  keyLight.shadow.camera.bottom = -20;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 70;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.025;
  group.add(keyLight);

  const rimLight = new THREE.DirectionalLight(
    lighting === 'night' ? 0x60a5fa : 0xe0f2fe,
    lighting === 'night' ? 0.85 : 0.55
  );
  rimLight.position.set(-18, 14, -22);
  group.add(rimLight);

  // Atmospheric horizon fog matched to sky
  scene.background = new THREE.Color(lighting === 'night' ? 0x091122 : 0x5ba3e8);
  scene.fog = new THREE.FogExp2(lighting === 'night' ? 0x091122 : 0x7cb9ed, lighting === 'night' ? 0.011 : 0.0085);

  scene.add(group);

  return {
    group,
    crowdMesh,
    crowdBaseMatrices,
    crowdPhases,
    adBoardMat,
    flags,
    keyLight,
    hemiLight,
    rimLight,
    floodlightMaterials,
    skyMat,
    dispose: () => {
      scene.remove(group);
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function applyStadiumLighting(
  scene: THREE.Scene,
  stadium: BuiltStadium,
  lighting: LightingMode
) {
  const isNight = lighting === 'night';
  const bgHex = isNight ? 0x091122 : 0x5ba3e8;
  stadium.skyMat.color.setHex(bgHex);
  scene.background = new THREE.Color(bgHex);
  scene.fog = new THREE.FogExp2(isNight ? 0x091122 : 0x7cb9ed, isNight ? 0.011 : 0.0085);
  stadium.hemiLight.color.setHex(isNight ? 0x5c7ea8 : 0xbae6fd);
  stadium.hemiLight.groundColor.setHex(isNight ? 0x1e293b : 0x3b6e35);
  stadium.hemiLight.intensity = isNight ? 0.72 : 0.95;
  stadium.keyLight.color.setHex(isNight ? 0xfff3d1 : 0xfff6e0);
  stadium.keyLight.intensity = isNight ? 1.85 : 2.15;
  stadium.rimLight.color.setHex(isNight ? 0x60a5fa : 0xe0f2fe);
  stadium.rimLight.intensity = isNight ? 0.85 : 0.55;
  stadium.adBoardMat.emissiveIntensity = isNight ? 0.55 : 0.2;
  stadium.floodlightMaterials.forEach((m) => m.color.setHex(isNight ? 0xfff8db : 0xcbd5e1));
}
