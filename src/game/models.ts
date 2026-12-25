import * as THREE from 'three';
import { createJerseyNumberTexture } from './textures';
import { FighterState, PlayerDefinition } from './types';

export interface ArticulatedFighterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  specialAura: THREE.Mesh;
  teamRing: THREE.Mesh;
  stunStars: THREE.Group;
  jerseyMat: THREE.MeshStandardMaterial;
  bootMat: THREE.MeshStandardMaterial;
  beltMesh: THREE.Mesh;
  lastJerseyHex: string;
  lastBootHex: string;
  lastNumber: number;
  animTime: number;
}

/**
 * Builds a composite 14-part articulated 3D soccer-wrestler fighter (grounded bottom-center pivot y=0).
 * Varies PBR roughness/metalness cleanly across jersey fabric, skin, glossy cleats, and gold belt trim.
 */
export function buildFighterRig(
  def: PlayerDefinition,
  slot: 0 | 1,
  jerseyHex?: string,
  bootHex?: string
): ArticulatedFighterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const primary = jerseyHex && jerseyHex !== 'default' ? jerseyHex : def.primaryColor;
  const boots = bootHex || '#111827';
  const jerseyTex = createJerseyNumberTexture(primary, def.jerseyNumber);

  const jerseyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: jerseyTex,
    roughness: 0.82,
    metalness: 0.05,
  });
  const solidJerseyMat = new THREE.MeshStandardMaterial({
    color: primary,
    roughness: 0.82,
    metalness: 0.05,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: def.secondaryColor,
    roughness: 0.86,
    metalness: 0.04,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: def.skinTone,
    roughness: 0.6,
    metalness: 0.05,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: boots,
    roughness: 0.28,
    metalness: 0.35,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: '#1b1613',
    roughness: 0.9,
    metalness: 0.0,
  });
  const tapeMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.92,
    metalness: 0.0,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    roughness: 0.22,
    metalness: 0.88,
  });

  // 1. Torso (broad athletic wrestler chest tapering toward waist)
  const chestGeo = new THREE.CylinderGeometry(0.36, 0.26, 0.72, 12);
  const chest = new THREE.Mesh(chestGeo, jerseyMat);
  chest.scale.set(1.12, 1, 0.74);
  chest.position.y = 1.24;
  chest.castShadow = true;
  chest.receiveShadow = true;
  bodyPivot.add(chest);

  // 2. Shoulder pads / traps silhouette
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.56, 6, 10), solidJerseyMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.position.y = 1.54;
  shoulders.castShadow = true;
  bodyPivot.add(shoulders);

  // 3. Athletic shorts & championship belt trim
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.34, 12), shortsMat);
  waist.scale.set(1.06, 1, 0.78);
  waist.position.y = 0.79;
  waist.castShadow = true;
  bodyPivot.add(waist);

  const beltMesh = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 8, 18), goldTrimMat);
  beltMesh.rotation.x = Math.PI / 2;
  beltMesh.scale.set(1.05, 0.8, 1);
  beltMesh.position.y = 0.92;
  bodyPivot.add(beltMesh);

  // 4. Neck & Head group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.65, 0);
  bodyPivot.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.18, 10), skinMat);
  neck.position.y = 0.05;
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), skinMat);
  head.scale.set(0.95, 1.06, 0.98);
  head.position.y = 0.25;
  head.castShadow = true;
  headGroup.add(head);

  // Hair styles for distinct fighter silhouettes
  if (def.hairStyle === 'mohawk') {
    const mohawk = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.36), hairMat);
    mohawk.position.set(0, 0.46, -0.02);
    headGroup.add(mohawk);
  } else if (def.hairStyle === 'headband') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.032, 8, 18), goldTrimMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.34;
    headGroup.add(band);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48), hairMat);
    cap.position.y = 0.29;
    headGroup.add(cap);
  } else if (def.hairStyle === 'spiky') {
    for (let i = -1; i <= 1; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 6), hairMat);
      spike.position.set(i * 0.09, 0.47, 0);
      spike.rotation.z = -i * 0.3;
      headGroup.add(spike);
    }
  } else {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.225, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
    cap.position.y = 0.28;
    headGroup.add(cap);
  }

  // Forward-facing eyes (looking toward +X initially to align with facing=0)
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
  eyeL.position.set(0.19, 0.27, -0.075);
  eyeR.position.set(0.19, 0.27, 0.075);
  headGroup.add(eyeL, eyeR);

  // 5. Articulated Arms with wrist tape
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(0, 1.5, side * 0.44);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.28, 6, 8), skinMat);
    upper.position.y = -0.18;
    upper.castShadow = true;
    arm.add(upper);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.25, 6, 8), skinMat);
    forearm.position.set(0.06, -0.45, 0);
    forearm.rotation.z = 0.22;
    forearm.castShadow = true;
    arm.add(forearm);

    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 10), tapeMat);
    wrist.position.set(0.09, -0.56, 0);
    wrist.rotation.z = 0.22;
    arm.add(wrist);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), skinMat);
    hand.position.set(0.11, -0.64, 0);
    arm.add(hand);

    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyPivot.add(leftArm, rightArm);

  // 6. Articulated Legs + glossy stadium boots
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(0, 0.72, side * 0.18);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.26, 6, 8), skinMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    leg.add(thigh);

    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.34, 10), solidJerseyMat);
    sock.position.y = -0.46;
    sock.castShadow = true;
    leg.add(sock);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.17), bootMat);
    boot.position.set(0.07, -0.66, 0);
    boot.castShadow = true;
    leg.add(boot);

    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // 7. Team Ground Ring (high clarity on mobile screens)
  const ringColor = slot === 0 ? 0xf59e0b : 0x38bdf8;
  const ringGeo = new THREE.RingGeometry(0.56, 0.72, 28);
  const ringMat = new THREE.MeshBasicMaterial({
    color: ringColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const teamRing = new THREE.Mesh(ringGeo, ringMat);
  teamRing.rotation.x = -Math.PI / 2;
  teamRing.position.y = 0.03;
  root.add(teamRing);

  // 8. Special Ready Aura Ring
  const auraGeo = new THREE.RingGeometry(0.76, 1.04, 32);
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const specialAura = new THREE.Mesh(auraGeo, auraMat);
  specialAura.rotation.x = -Math.PI / 2;
  specialAura.position.y = 0.04;
  root.add(specialAura);

  // 9. Non-violent Dizzy Stars shown during wrestling knockdown stun
  const stunStars = new THREE.Group();
  stunStars.position.y = 2.15;
  stunStars.visible = false;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    star.position.set(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42);
    stunStars.add(star);
  }
  root.add(stunStars);

  return {
    root,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    specialAura,
    teamRing,
    stunStars,
    jerseyMat,
    bootMat,
    beltMesh,
    lastJerseyHex: primary,
    lastBootHex: boots,
    lastNumber: def.jerseyNumber,
    animTime: 0,
  };
}

/**
 * Updates articulated rig kinematics from authoritative FighterState.
 */
export function updateFighterRig(
  rig: ArticulatedFighterRig,
  state: FighterState,
  dt: number
) {
  rig.animTime += dt;

  // Dynamic cosmetic color sync if user changed kit/boots
  if (state.primaryColor !== rig.lastJerseyHex || state.jerseyNumber !== rig.lastNumber) {
    rig.lastJerseyHex = state.primaryColor;
    rig.lastNumber = state.jerseyNumber;
    const oldMap = rig.jerseyMat.map;
    rig.jerseyMat.map = createJerseyNumberTexture(state.primaryColor, state.jerseyNumber);
    rig.jerseyMat.needsUpdate = true;
    oldMap?.dispose();
  }
  if (state.bootColor !== rig.lastBootHex) {
    rig.lastBootHex = state.bootColor;
    rig.bootMat.color.set(state.bootColor);
  }

  // Transform root (rotate Y so facing=0 aligns along +X, matching mesh forward!)
  rig.root.position.set(state.x, state.y, state.z);
  rig.root.rotation.y = -state.facing;

  // Reset base pose smoothly
  rig.bodyPivot.rotation.set(0, 0, 0);
  rig.bodyPivot.position.set(0, 0, 0);
  rig.headGroup.rotation.set(0, 0, 0);
  rig.leftArm.rotation.set(0, 0, 0);
  rig.rightArm.rotation.set(0, 0, 0);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);

  const speed = Math.hypot(state.vx, state.vz);
  const t = rig.animTime;

  switch (state.action) {
    case 'run': {
      const cycle = t * (8 + speed * 0.75);
      const stride = Math.min(0.95, 0.35 + speed * 0.06);
      rig.leftLeg.rotation.z = Math.sin(cycle) * stride;
      rig.rightLeg.rotation.z = -Math.sin(cycle) * stride;
      rig.leftArm.rotation.z = -Math.sin(cycle) * stride * 0.85;
      rig.rightArm.rotation.z = Math.sin(cycle) * stride * 0.85;
      rig.bodyPivot.position.y = Math.abs(Math.sin(cycle)) * 0.09;
      rig.bodyPivot.rotation.z = -0.14 - (state.dashTimer > 0 ? 0.14 : 0);
      break;
    }
    case 'jump': {
      rig.leftLeg.rotation.z = 0.45;
      rig.rightLeg.rotation.z = -0.35;
      rig.leftArm.rotation.z = 0.65;
      rig.rightArm.rotation.z = 0.65;
      rig.bodyPivot.rotation.z = -0.1;
      break;
    }
    case 'kick': {
      const p = 1 - Math.min(1, state.actionTimer / 0.32);
      const swing = Math.sin(p * Math.PI) * 1.35;
      rig.rightLeg.rotation.z = swing;
      rig.leftLeg.rotation.z = -0.3;
      rig.leftArm.rotation.z = 0.5;
      rig.rightArm.rotation.z = -0.5;
      rig.bodyPivot.rotation.z = 0.15 * Math.sin(p * Math.PI);
      break;
    }
    case 'tackle': {
      // Dynamic wrestling shoulder-block / spear lunge!
      rig.bodyPivot.position.y = 0.32;
      rig.bodyPivot.rotation.z = -0.95;
      rig.leftArm.rotation.z = 1.25;
      rig.rightArm.rotation.z = 1.25;
      rig.leftLeg.rotation.z = -0.4;
      rig.rightLeg.rotation.z = 0.3;
      break;
    }
    case 'special': {
      // Spinning cyclone blast
      rig.bodyPivot.rotation.y = t * 24;
      rig.bodyPivot.position.y = 0.25;
      rig.leftArm.rotation.x = -1.2;
      rig.rightArm.rotation.x = 1.2;
      rig.leftLeg.rotation.z = 0.7;
      rig.rightLeg.rotation.z = -0.45;
      break;
    }
    case 'knockdown': {
      // Non-violent tumble & bounce recovery
      rig.bodyPivot.position.y = 0.35;
      rig.bodyPivot.rotation.z = 1.48;
      rig.leftArm.rotation.z = 0.8 + Math.sin(t * 10) * 0.2;
      rig.rightArm.rotation.z = -0.6 + Math.cos(t * 10) * 0.2;
      break;
    }
    case 'celebrate': {
      if (state.celebration === 'flip') {
        rig.bodyPivot.position.y = Math.abs(Math.sin(t * 4.5)) * 1.4;
        rig.bodyPivot.rotation.z = t * 7.5;
      } else if (state.celebration === 'slide') {
        rig.bodyPivot.position.y = -0.18;
        rig.bodyPivot.rotation.z = 0.38;
        rig.leftLeg.rotation.z = -1.1;
        rig.rightLeg.rotation.z = -1.1;
        rig.leftArm.rotation.x = -0.9;
        rig.rightArm.rotation.x = 0.9;
      } else if (state.celebration === 'belt') {
        rig.leftArm.rotation.x = -2.4;
        rig.rightArm.rotation.x = 2.4;
        rig.bodyPivot.position.y = Math.abs(Math.sin(t * 5)) * 0.14;
      } else {
        // Champion Roar fist pumps
        rig.leftArm.rotation.x = -2.2 + Math.sin(t * 10) * 0.25;
        rig.rightArm.rotation.x = 2.2 - Math.sin(t * 10) * 0.25;
        rig.bodyPivot.position.y = Math.abs(Math.sin(t * 6)) * 0.18;
      }
      break;
    }
    default: {
      // Athletic ready stance breathing bounce
      rig.bodyPivot.position.y = Math.sin(t * 4.2) * 0.035;
      rig.leftArm.rotation.x = -0.22;
      rig.rightArm.rotation.x = 0.22;
      rig.leftLeg.rotation.z = 0.08;
      rig.rightLeg.rotation.z = -0.08;
    }
  }

  // Special ready glowing aura
  const auraMat = rig.specialAura.material as THREE.MeshBasicMaterial;
  if (state.energy >= 100) {
    auraMat.opacity = 0.45 + Math.sin(t * 8) * 0.25;
    const s = 1 + Math.sin(t * 6) * 0.08;
    rig.specialAura.scale.set(s, s, 1);
  } else {
    auraMat.opacity = 0;
  }

  // Stun dizzy stars
  rig.stunStars.visible = state.stunTimer > 0;
  if (rig.stunStars.visible) {
    rig.stunStars.rotation.y = t * 6.5;
  }
}
