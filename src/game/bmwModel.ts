import * as THREE from 'three';
import {
  createBmwRoundelTexture,
  createBrakeRotorTexture,
  createClimatePanelTexture,
  createClusterTexture,
  createContactShadowTexture,
  createHoneycombTexture,
  createIDriveTexture,
  createPlateTexture,
  createShiftKnobTexture,
} from './textures';

export interface BmwF30Rig {
  root: THREE.Group;
  chassis: THREE.Group;
  wheelPivots: {
    fl: THREE.Group;
    fr: THREE.Group;
  };
  wheelMeshes: {
    fl: THREE.Group;
    fr: THREE.Group;
    rl: THREE.Group;
    rr: THREE.Group;
  };
  interior: {
    steeringWheel: THREE.Group;
    gearShifter: THREE.Group;
    handbrakeLever: THREE.Group;
    gasPedal: THREE.Group;
    brakePedal: THREE.Group;
    clutchPedal: THREE.Group;
    speedNeedle: THREE.Group;
    rpmNeedle: THREE.Group;
  };
  brakeLightMats: THREE.MeshStandardMaterial[];
  reverseLightMat: THREE.MeshStandardMaterial;
  headlightHaloMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Helper to create a clean beveled rounded-box BufferGeometry centered at (0,0,0).
 */
function createRoundedBox(
  w: number,
  h: number,
  d: number,
  radius: number,
  bevel = 0.045,
  segs = 3
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hw = w / 2 - bevel;
  const hh = h / 2 - bevel;
  const r = Math.min(radius, hw, hh);
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, d - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: segs,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

/**
 * Faithful procedural 3D replica of the user's Alpine White BMW F30 LCI M Sport sedan
 * from /public/assets/aistudio/image_2b6d1281.png.
 *
 * Coordinate convention:
 *   Forward = -Z (front bumper at z = -2.31m)
 *   Rear    = +Z (rear bumper at z = +2.31m)
 *   Right   = +X (half-width ~ 0.905m)
 *   Up      = +Y (wheels sit flush on y = 0, radius = 0.328m)
 */
export function buildBmwF30(maxAniso: number, isSoftwareGl: boolean): BmwF30Rig {
  const root = new THREE.Group();
  root.name = 'BMW_F30_MSport';

  const chassis = new THREE.Group();
  chassis.name = 'F30_Chassis';
  root.add(chassis);

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- Shared PBR Textures ---
  const plateTex = track(createPlateTexture(maxAniso));
  const roundelTex = track(createBmwRoundelTexture(maxAniso));
  const meshTex = track(createHoneycombTexture(maxAniso));
  const rotorTex = track(createBrakeRotorTexture(maxAniso));
  const shadowTex = track(createContactShadowTexture());
  const clusterTex = track(createClusterTexture(maxAniso));
  const iDriveTex = track(createIDriveTexture(maxAniso));
  const shiftKnobTex = track(createShiftKnobTexture(maxAniso));
  const climateTex = track(createClimatePanelTexture(maxAniso));

  // --- Materials ---
  const paintWhite = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4f7fa, // Glossy Metallic Alpine White matching photo with crisp sky clearcoat reflections
      metalness: 0.22,
      roughness: 0.13,
      clearcoat: 1.0,
      clearcoatRoughness: 0.018,
      reflectivity: 1.0,
      ior: 1.62,
      specularIntensity: 1.0,
      envMapIntensity: 2.0,
    })
  );

  const glossBlack = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x090b0f,
      metalness: 0.62,
      roughness: 0.09,
      clearcoat: 1.0,
      clearcoatRoughness: 0.025,
      reflectivity: 1.0,
      envMapIntensity: 2.1,
    })
  );

  const matteBlack = track(
    new THREE.MeshStandardMaterial({
      color: 0x121418,
      metalness: 0.12,
      roughness: 0.84,
    })
  );

  const diffuserMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1f2329,
      metalness: 0.36,
      roughness: 0.56,
    })
  );

  const meshIntakeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: meshTex,
      metalness: 0.25,
      roughness: 0.64,
    })
  );

  // Heavy limo-tint dark glass matching the photo from outside,
  // FrontSide ONLY so the interior cockpit camera looks cleanly through onto the highway!
  const tintGlass = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x05070a,
      metalness: 0.22,
      roughness: 0.025,
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      reflectivity: 1.0,
      envMapIntensity: 1.15,
      side: THREE.FrontSide,
    })
  );

  const sunroofGlass = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x060a10,
      metalness: 0.22,
      roughness: 0.025,
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      reflectivity: 1.0,
      envMapIntensity: 1.25,
      transparent: true,
      opacity: 0.90,
      side: THREE.DoubleSide,
    })
  );

  const headLensCover = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xeaf2fc,
      metalness: 0.08,
      roughness: 0.03,
      transparent: true,
      opacity: isSoftwareGl ? 0.24 : 0.18,
      depthWrite: false,
      clearcoat: 1.0,
      envMapIntensity: 2.0,
    })
  );

  const chromeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xeaf0f6,
      metalness: 0.98,
      roughness: 0.06,
      clearcoat: 0.6,
      clearcoatRoughness: 0.03,
      envMapIntensity: 2.4,
    })
  );

  const wheelBlackMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x161a22,
      metalness: 0.92,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 2.25,
    })
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x171a1e,
      metalness: 0.05,
      roughness: 0.88,
    })
  );

  const rotorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: rotorTex,
      metalness: 0.88,
      roughness: 0.26,
    })
  );

  const caliperMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4048,
      metalness: 0.6,
      roughness: 0.36,
    })
  );

  const plateMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: plateTex,
      metalness: 0.05,
      roughness: 0.34,
    })
  );

  const roundelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: roundelTex,
      metalness: 0.35,
      roughness: 0.14,
    })
  );

  const headlightHaloMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf6fbff,
      emissive: 0xdceeff,
      emissiveIntensity: 2.4,
      roughness: 0.08,
      metalness: 0.05,
    })
  );

  const fogLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf5f9ff,
      emissive: 0xd4e8ff,
      emissiveIntensity: 1.35,
      roughness: 0.1,
    })
  );

  const turnSignalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffa820,
      emissive: 0xff8800,
      emissiveIntensity: 0.4,
      roughness: 0.2,
    })
  );

  const tailRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8a0d14,
      emissive: 0xd4141e,
      emissiveIntensity: 0.75,
      roughness: 0.18,
      metalness: 0.15,
    })
  );

  const brakeLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xa61018,
      emissive: 0xff1c24,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.1,
    })
  );

  const reverseLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe8edf2,
      emissive: 0xffffff,
      emissiveIntensity: 0.0,
      roughness: 0.15,
    })
  );

  const setShadow = (obj: THREE.Object3D, cast = true, receive = true) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = cast;
      obj.receiveShadow = receive;
    }
  };

  // =========================================================================
  // 1. CONTACT SHADOW (flush on road beneath car)
  // =========================================================================
  const contactGeo = track(new THREE.PlaneGeometry(2.75, 5.45));
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
    })
  );
  const contactMesh = new THREE.Mesh(contactGeo, contactMat);
  contactMesh.position.set(0, 0.035, 0);
  contactMesh.renderOrder = 1;
  root.add(contactMesh);

  // =========================================================================
  // 2. LOWER CHASSIS & DOORS (hollow cabin tub between z = -0.82 and +1.08!)
  //    Identical seamless exterior silhouette with cavernous interior legroom.
  // =========================================================================
  // Front engine-bay block (z = -2.17 .. -0.82)
  const frontBayGeo = track(createRoundedBox(1.68, 0.68, 1.35, 0.11, 0.05, 3));
  const frontBay = new THREE.Mesh(frontBayGeo, paintWhite);
  frontBay.position.set(0, 0.56, -1.495);
  setShadow(frontBay, true, true);
  chassis.add(frontBay);

  // Rear trunk tub block (z = +1.08 .. +2.17)
  const rearBayGeo = track(createRoundedBox(1.68, 0.68, 1.09, 0.11, 0.05, 3));
  const rearBay = new THREE.Mesh(rearBayGeo, paintWhite);
  rearBay.position.set(0, 0.56, 1.625);
  setShadow(rearBay, true, true);
  chassis.add(rearBay);

  // Left & Right outer door slabs keeping exact 1.68m exterior width
  const sideWallGeo = track(createRoundedBox(0.11, 0.68, 2.04, 0.04, 0.025, 2));
  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(sideWallGeo, paintWhite);
    sideWall.position.set(side * 0.785, 0.56, 0.13);
    setShadow(sideWall, true, true);
    chassis.add(sideWall);
  }

  // Dark interior floor carpet pan & front/rear bulkheads closing the cockpit
  const carpetMat = track(new THREE.MeshStandardMaterial({ color: 0x171a1f, roughness: 0.94, metalness: 0.0 }));
  const floorPanGeo = track(new THREE.BoxGeometry(1.52, 0.06, 2.0));
  const floorPan = new THREE.Mesh(floorPanGeo, carpetMat);
  floorPan.position.set(0, 0.25, 0.13);
  chassis.add(floorPan);

  const bulkheadGeo = track(new THREE.BoxGeometry(1.52, 0.64, 0.06));
  const rearBulkhead = new THREE.Mesh(bulkheadGeo, carpetMat);
  rearBulkhead.position.set(0, 0.57, 1.07);
  chassis.add(rearBulkhead);
  const frontFirewall = new THREE.Mesh(bulkheadGeo, carpetMat);
  frontFirewall.position.set(0, 0.57, -0.82);
  chassis.add(frontFirewall);

  // Dark inner underbody floor & recessed wheel-well cutouts (tucked INWARD so spokes show clearly!)
  const underPanGeo = track(new THREE.BoxGeometry(1.56, 0.10, 4.10));
  const underPan = new THREE.Mesh(underPanGeo, matteBlack);
  underPan.position.set(0, 0.21, 0.0);
  chassis.add(underPan);

  const wellMat = track(new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.92 }));
  const wellGeo = track(new THREE.CylinderGeometry(0.375, 0.375, 0.20, 20));
  wellGeo.rotateZ(Math.PI / 2);
  for (const wz of [-1.405, 1.405]) {
    for (const side of [-1, 1]) {
      const well = new THREE.Mesh(wellGeo, wellMat);
      well.position.set(side * 0.62, 0.33, wz);
      chassis.add(well);
    }
  }

  // Sculpted flared wheel arch eyebrows framing each 19" black alloy wheel!
  const archLipGeo = track(new THREE.TorusGeometry(0.378, 0.042, 10, 24, Math.PI));
  archLipGeo.rotateY(Math.PI / 2);
  for (const wz of [-1.405, 1.405]) {
    for (const side of [-1, 1]) {
      const archLip = new THREE.Mesh(archLipGeo, paintWhite);
      archLip.position.set(side * 0.845, 0.335, wz);
      archLip.scale.set(0.65, 1.0, 1.02);
      setShadow(archLip, true, true);
      chassis.add(archLip);
    }
  }

  // M Sport lower side skirts between wheels
  for (const side of [-1, 1]) {
    const skirtGeo = track(createRoundedBox(0.11, 0.13, 1.98, 0.03, 0.015, 2));
    const skirt = new THREE.Mesh(skirtGeo, paintWhite);
    skirt.position.set(side * 0.835, 0.215, 0.0);
    setShadow(skirt, true, true);
    chassis.add(skirt);

    const skirtShadowGeo = track(new THREE.BoxGeometry(0.03, 0.025, 1.96));
    const skirtShadow = new THREE.Mesh(skirtShadowGeo, matteBlack);
    skirtShadow.position.set(side * 0.855, 0.16, 0.0);
    chassis.add(skirtShadow);

    // Subtle crisp F30 tornado shoulder line (flush against doors)
    const creaseGeo = track(new THREE.BoxGeometry(0.025, 0.024, 3.62));
    const crease = new THREE.Mesh(creaseGeo, paintWhite);
    crease.position.set(side * 0.838, 0.785, 0.06);
    crease.rotation.x = -0.02;
    chassis.add(crease);

    // Subtle door panel seam hairlines (front/rear doors)
    const seamMat = track(new THREE.MeshBasicMaterial({ color: 0x9aa2ac }));
    for (const sz of [-0.82, 0.20, 1.08]) {
      const seamGeo = track(new THREE.BoxGeometry(0.008, 0.61, 0.008));
      const seam = new THREE.Mesh(seamGeo, seamMat);
      seam.position.set(side * 0.842, 0.57, sz);
      chassis.add(seam);
    }

    // Body-colored F30 door handles along shoulder crease
    for (const hz of [-0.05, 0.86]) {
      const handleGeo = track(createRoundedBox(0.042, 0.036, 0.18, 0.01, 0.006, 2));
      const handle = new THREE.Mesh(handleGeo, paintWhite);
      handle.position.set(side * 0.848, 0.79 + (hz > 0 ? 0.02 : 0), hz);
      chassis.add(handle);
    }

    // M Sport front fender vent trim behind front wheel arch
    const ventGeo = track(new THREE.BoxGeometry(0.016, 0.035, 0.11));
    const vent = new THREE.Mesh(ventGeo, glossBlack);
    vent.position.set(side * 0.842, 0.63, -0.92);
    chassis.add(vent);
  }

  // =========================================================================
  // 3. SCULPTED HOOD (cleanly sloped right down to kidney grilles — NO blocking loaf!)
  // =========================================================================
  const hoodGeo = track(createRoundedBox(1.68, 0.085, 1.38, 0.09, 0.03, 3));
  const hood = new THREE.Mesh(hoodGeo, paintWhite);
  hood.position.set(0, 0.815, -1.52);
  hood.rotation.x = -0.125; // slopes DOWN forward to meet the kidney grilles seamlessly!
  setShadow(hood, true, true);
  chassis.add(hood);

  // Twin crisp V-shaped BMW power creases on the hood
  for (const side of [-1, 1]) {
    const hCreaseGeo = track(new THREE.BoxGeometry(0.03, 0.02, 1.24));
    const hCrease = new THREE.Mesh(hCreaseGeo, paintWhite);
    hCrease.position.set(side * 0.30, 0.858, -1.50);
    hCrease.rotation.x = -0.125;
    hCrease.rotation.y = side * -0.15;
    chassis.add(hCrease);
  }

  // =========================================================================
  // 4. FRONT FASCIA — EXACT MATCH TO PHOTO:
  //    Full-width M Sport bumper, dual black double-slat kidney grilles,
  //    BMW hood roundel, yellow "AMG OTOMOTİV" plate, lower diamond-mesh intake,
  //    side intakes with round fog lights, tapered LCI dual halo LED headlights
  // =========================================================================
  // Lower sculpted M Sport front bumper apron (flush with midTub!)
  const frontBumperGeo = track(createRoundedBox(1.81, 0.42, 0.36, 0.08, 0.038, 3));
  const frontBumper = new THREE.Mesh(frontBumperGeo, paintWhite);
  frontBumper.position.set(0, 0.385, -2.11);
  setShadow(frontBumper, true, true);
  chassis.add(frontBumper);

  // Upper bumper bridge strip cleanly sitting behind grille & headlights (never covering them!)
  const upperBridgeGeo = track(createRoundedBox(1.78, 0.19, 0.24, 0.06, 0.028, 3));
  const upperBridge = new THREE.Mesh(upperBridgeGeo, paintWhite);
  upperBridge.position.set(0, 0.64, -2.09);
  setShadow(upperBridge, true, true);
  chassis.add(upperBridge);

  // M Sport lower chin spoiler lip extensions wrapping corners
  for (const side of [-1, 1]) {
    const lipGeo = track(createRoundedBox(0.56, 0.068, 0.20, 0.025, 0.014, 2));
    const lip = new THREE.Mesh(lipGeo, paintWhite);
    lip.position.set(side * 0.61, 0.185, -2.21);
    lip.rotation.y = side * -0.07;
    setShadow(lip, true, true);
    chassis.add(lip);
  }
  const centerLipGeo = track(new THREE.BoxGeometry(0.92, 0.044, 0.14));
  const centerLip = new THREE.Mesh(centerLipGeo, paintWhite);
  centerLip.position.set(0, 0.178, -2.22);
  chassis.add(centerLip);

  // Center lower trapezoidal black mesh intake
  const cIntakeGeo = track(new THREE.BoxGeometry(0.76, 0.155, 0.04));
  const cIntake = new THREE.Mesh(cIntakeGeo, meshIntakeMat);
  cIntake.position.set(0, 0.275, -2.288);
  chassis.add(cIntake);

  const cIntakeBorderGeo = track(new THREE.BoxGeometry(0.79, 0.018, 0.05));
  const cTopBar = new THREE.Mesh(cIntakeBorderGeo, glossBlack);
  cTopBar.position.set(0, 0.354, -2.29);
  chassis.add(cTopBar);
  const cMidSlat = new THREE.Mesh(cIntakeBorderGeo, glossBlack);
  cMidSlat.scale.set(0.96, 0.65, 0.8);
  cMidSlat.position.set(0, 0.275, -2.294);
  chassis.add(cMidSlat);

  // Left & Right M Sport side intakes with honeycomb mesh + round fog lights (exact photo match!)
  for (const side of [-1, 1]) {
    const sIntakeGrp = new THREE.Group();
    sIntakeGrp.position.set(side * 0.625, 0.295, -2.275);
    sIntakeGrp.rotation.y = side * -0.09;

    const sBackGeo = track(new THREE.BoxGeometry(0.36, 0.14, 0.036));
    const sBack = new THREE.Mesh(sBackGeo, meshIntakeMat);
    sIntakeGrp.add(sBack);

    const hBarGeo = track(new THREE.BoxGeometry(0.38, 0.016, 0.048));
    const topBar = new THREE.Mesh(hBarGeo, glossBlack);
    topBar.position.y = 0.07;
    sIntakeGrp.add(topBar);
    const botBar = new THREE.Mesh(hBarGeo, glossBlack);
    botBar.position.y = -0.07;
    sIntakeGrp.add(botBar);

    const midBlade = new THREE.Mesh(hBarGeo, glossBlack);
    midBlade.scale.set(0.95, 0.65, 0.9);
    midBlade.position.y = 0.004;
    sIntakeGrp.add(midBlade);

    // Round LED Fog Light in outer upper corner of side intake (clearly visible!)
    const fogBezelGeo = track(new THREE.CylinderGeometry(0.044, 0.044, 0.045, 16));
    fogBezelGeo.rotateX(Math.PI / 2);
    const fogBezel = new THREE.Mesh(fogBezelGeo, glossBlack);
    fogBezel.position.set(side * 0.088, 0.022, -0.022);
    sIntakeGrp.add(fogBezel);

    const fogBulbGeo = track(new THREE.CylinderGeometry(0.031, 0.031, 0.016, 16));
    fogBulbGeo.rotateX(Math.PI / 2);
    const fogBulb = new THREE.Mesh(fogBulbGeo, fogLightMat);
    fogBulb.position.set(side * 0.088, 0.022, -0.044);
    sIntakeGrp.add(fogBulb);

    chassis.add(sIntakeGrp);
  }

  // Yellow Turkish Dealership Front License Plate ("AMG OTOMOTİV")
  const plateGeo = track(new THREE.BoxGeometry(0.56, 0.136, 0.026));
  const frontPlate = new THREE.Mesh(plateGeo, [
    matteBlack,
    matteBlack,
    matteBlack,
    matteBlack,
    matteBlack,
    plateMat, // -Z faces forward
  ]);
  frontPlate.position.set(0, 0.435, -2.305);
  chassis.add(frontPlate);

  // Dual Gloss Black BMW F30 Kidney Grilles (double vertical slats!)
  const kidneyShape = new THREE.Shape();
  kidneyShape.moveTo(-0.155, -0.092);
  kidneyShape.quadraticCurveTo(-0.188, -0.035, -0.178, 0.048);
  kidneyShape.quadraticCurveTo(-0.165, 0.098, -0.085, 0.10);
  kidneyShape.lineTo(0.095, 0.096);
  kidneyShape.quadraticCurveTo(0.168, 0.09, 0.175, 0.022);
  kidneyShape.quadraticCurveTo(0.178, -0.074, 0.118, -0.094);
  kidneyShape.lineTo(-0.085, -0.096);
  kidneyShape.quadraticCurveTo(-0.14, -0.096, -0.155, -0.092);

  const kidneyFrameGeo = track(
    new THREE.ExtrudeGeometry(kidneyShape, {
      depth: 0.048,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.015,
      bevelSegments: 2,
    })
  );
  const kidneyHoleGeo = track(new THREE.ExtrudeGeometry(kidneyShape, { depth: 0.04, bevelEnabled: false }));
  const slatGeo = track(new THREE.BoxGeometry(0.010, 0.178, 0.028));

  for (const side of [-1, 1]) {
    const kGroup = new THREE.Group();
    kGroup.position.set(side * 0.214, 0.618, -2.275);
    kGroup.rotation.y = side * -0.04;
    if (side === -1) kGroup.scale.x = -1;

    const frame = new THREE.Mesh(kidneyFrameGeo, glossBlack);
    kGroup.add(frame);

    const cavity = new THREE.Mesh(kidneyHoleGeo, matteBlack);
    cavity.scale.set(0.88, 0.85, 1.0);
    cavity.position.z = -0.01;
    kGroup.add(cavity);

    for (let s = 0; s < 8; s++) {
      const sx = -0.126 + s * 0.036;
      const b1 = new THREE.Mesh(slatGeo, glossBlack);
      b1.position.set(sx - 0.006, 0, -0.012);
      kGroup.add(b1);
      const b2 = new THREE.Mesh(slatGeo, glossBlack);
      b2.position.set(sx + 0.006, 0, -0.012);
      kGroup.add(b2);
    }
    chassis.add(kGroup);
  }

  // BMW Blue/White Roundel Emblem centered above kidney grilles on front hood nose!
  const roundelGeo = track(new THREE.CylinderGeometry(0.056, 0.056, 0.014, 24));
  const frontRoundel = new THREE.Mesh(roundelGeo, [chromeMat, roundelMat, chromeMat]);
  frontRoundel.position.set(0, 0.784, -2.14);
  frontRoundel.rotation.x = -0.125;
  chassis.add(frontRoundel);

  // BMW F30 LCI Tapered LED Headlights with Dual Flattened-Bottom Angel-Eye Halos (fully exposed!)
  const haloPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    let px = Math.cos(a) * 0.054;
    let py = Math.sin(a) * 0.042;
    if (py < -0.025) py = -0.025;
    if (py > 0.032) py = 0.032;
    haloPts.push(new THREE.Vector3(px, py, 0));
  }
  const haloCurve = new THREE.CatmullRomCurve3(haloPts, true);
  const haloGeo = track(new THREE.TubeGeometry(haloCurve, 22, 0.0082, 6, true));
  const projGeo = track(new THREE.SphereGeometry(0.026, 12, 12));
  const browGeo = track(new THREE.BoxGeometry(0.35, 0.014, 0.02));

  for (const side of [-1, 1]) {
    const hlGrp = new THREE.Group();
    hlGrp.position.set(side * 0.625, 0.642, -2.238);
    hlGrp.rotation.y = side * -0.18;
    hlGrp.rotation.x = 0.04;

    // Dark recessed headlamp housing
    const housingGeo = track(new THREE.BoxGeometry(0.43, 0.128, 0.12));
    const housing = new THREE.Mesh(housingGeo, glossBlack);
    housing.position.z = 0.03;
    hlGrp.add(housing);

    // Sleek white LED eyebrow connecting cleanly toward kidney grille
    const brow = new THREE.Mesh(browGeo, headlightHaloMat);
    brow.position.set(side * -0.02, 0.052, -0.036);
    brow.rotation.z = side * 0.06;
    hlGrp.add(brow);

    // Dual iconic hexagonal/flattened-bottom BMW angel-eye LED halos
    for (const ox of [-0.088, 0.072]) {
      const halo = new THREE.Mesh(haloGeo, headlightHaloMat);
      halo.position.set(ox, -0.002, -0.04);
      hlGrp.add(halo);

      const proj = new THREE.Mesh(projGeo, fogLightMat);
      proj.position.set(ox, -0.002, -0.022);
      hlGrp.add(proj);
    }

    // Subtle amber outer corner accent
    const indGeo = track(new THREE.BoxGeometry(0.038, 0.024, 0.02));
    const ind = new THREE.Mesh(indGeo, turnSignalMat);
    ind.position.set(side * 0.175, 0.018, -0.034);
    hlGrp.add(ind);

    // Clear outer headlamp lens cover
    const lensGeo = track(new THREE.BoxGeometry(0.438, 0.136, 0.022));
    const lens = new THREE.Mesh(lensGeo, headLensCover);
    lens.position.set(0, 0, -0.044);
    lens.renderOrder = 3;
    hlGrp.add(lens);

    chassis.add(hlGrp);
  }

  // =========================================================================
  // 5. HOLLOW CABIN GREENHOUSE, OUTWARD-FACING LIMO-TINT GLASS, PILLARS,
  //    SHADOWLINE TRIM & TILTED SUNROOF
  // =========================================================================
  const headlinerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b1f26,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );

  // Sculpted thin Alpine White roof panel with real sunroof aperture cutout!
  const roofOutline = new THREE.Shape();
  roofOutline.moveTo(-0.62, -0.22);
  roofOutline.lineTo(0.62, -0.22);
  roofOutline.lineTo(0.60, 0.94);
  roofOutline.lineTo(-0.60, 0.94);
  roofOutline.closePath();

  const sunroofHole = new THREE.Path();
  sunroofHole.moveTo(-0.39, -0.14);
  sunroofHole.lineTo(0.39, -0.14);
  sunroofHole.lineTo(0.39, 0.30);
  sunroofHole.lineTo(-0.39, 0.30);
  sunroofHole.closePath();
  roofOutline.holes.push(sunroofHole);

  const roofShellGeo = track(
    new THREE.ExtrudeGeometry(roofOutline, {
      depth: 0.048,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.016,
      bevelSegments: 2,
    })
  );
  roofShellGeo.rotateX(Math.PI / 2); // maps shape (X, Y) -> world (X, Z) with downward extrude
  const rp = roofShellGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rp.count; i++) {
    const rx = rp.getX(i);
    const ry = rp.getY(i);
    const rz = rp.getZ(i);
    const crown = Math.max(0, 1 - (rx / 0.65) ** 2) * 0.025;
    const arch = Math.max(0, 1 - ((rz - 0.36) / 0.68) ** 2) * 0.032;
    rp.setY(i, ry + crown + arch);
  }
  roofShellGeo.computeVertexNormals();
  const roofShell = new THREE.Mesh(roofShellGeo, paintWhite);
  roofShell.position.set(0, 1.41, 0);
  setShadow(roofShell, true, true);
  chassis.add(roofShell);

  // Dark anthracite M Sport headliner lining right underneath the roof
  const hlGeo = track(new THREE.ShapeGeometry(roofOutline));
  hlGeo.rotateX(Math.PI / 2);
  const hlMesh = new THREE.Mesh(hlGeo, headlinerMat);
  hlMesh.position.set(0, 1.385, 0);
  chassis.add(hlMesh);

  // A-pillars, B-pillars, C-pillars (white outer + dark inner trim)
  const addPillar = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    w: number,
    d: number,
    mat: THREE.Material
  ) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
    const geo = track(new THREE.BoxGeometry(w, len, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(mid);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    setShadow(mesh, true, true);
    chassis.add(mesh);
    return mesh;
  };

  for (const side of [-1, 1]) {
    // Sleek A-pillar framing windshield
    addPillar(
      new THREE.Vector3(side * 0.72, 0.89, -0.84),
      new THREE.Vector3(side * 0.60, 1.39, -0.19),
      0.068,
      0.072,
      paintWhite
    );
    // Dark inner A-pillar liner facing cabin (wide enough to cover outer white inside cockpit!)
    addPillar(
      new THREE.Vector3(side * 0.688, 0.89, -0.80),
      new THREE.Vector3(side * 0.575, 1.38, -0.175),
      0.068,
      0.062,
      headlinerMat
    );

    // Sleek contoured F30 C-pillar sail panel (no boxy overhang above roof!)
    const cpShape = new THREE.Shape();
    cpShape.moveTo(0.86, 1.395);
    cpShape.quadraticCurveTo(1.26, 1.24, 1.56, 0.90);
    cpShape.lineTo(1.16, 0.90);
    cpShape.quadraticCurveTo(1.12, 1.07, 0.94, 1.26);
    cpShape.lineTo(0.80, 1.395);
    cpShape.closePath();

    const cpGeo = track(
      new THREE.ExtrudeGeometry(cpShape, {
        depth: 0.085,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.012,
        bevelSegments: 2,
      })
    );
    cpGeo.translate(0, 0, -0.0425);
    cpGeo.rotateY(-Math.PI / 2);
    const cPillarMesh = new THREE.Mesh(cpGeo, paintWhite);
    cPillarMesh.position.set(side * 0.825, 0.01, 0);
    cPillarMesh.rotation.z = side * 0.145;
    setShadow(cPillarMesh, true, true);
    chassis.add(cPillarMesh);

    // Upper roof side rail connecting A-pillar -> B-pillar -> C-pillar seamlessly
    addPillar(
      new THREE.Vector3(side * 0.60, 1.392, -0.21),
      new THREE.Vector3(side * 0.60, 1.392, 0.90),
      0.068,
      0.068,
      paintWhite
    );
  }

  // Front & rear window header bars (white exterior + dark anthracite inner trim)
  const frontHeaderGeo = track(new THREE.BoxGeometry(1.24, 0.068, 0.09));
  const frontHeader = new THREE.Mesh(frontHeaderGeo, paintWhite);
  frontHeader.position.set(0, 1.39, -0.21);
  chassis.add(frontHeader);

  const frontHeaderInnerGeo = track(new THREE.BoxGeometry(1.20, 0.072, 0.095));
  const frontHeaderInner = new THREE.Mesh(frontHeaderInnerGeo, headlinerMat);
  frontHeaderInner.position.set(0, 1.372, -0.185);
  chassis.add(frontHeaderInner);

  const rearHeaderGeo = track(new THREE.BoxGeometry(1.24, 0.068, 0.10));
  const rearHeader = new THREE.Mesh(rearHeaderGeo, paintWhite);
  rearHeader.position.set(0, 1.385, 0.93);
  chassis.add(rearHeader);

  // Rear dark parcel shelf under rear window
  const parcelGeo = track(new THREE.BoxGeometry(1.38, 0.05, 0.56));
  const parcel = new THREE.Mesh(parcelGeo, headlinerMat);
  parcel.position.set(0, 0.90, 1.24);
  chassis.add(parcel);

  // --- Front Limo-Tinted Windshield (single-sided FrontSide pointing UP & FORWARD!) ---
  // Outside: dark reflective limo tint matching photo. Inside: 100% clear view!
  const wsGeo = track(new THREE.PlaneGeometry(1.24, 0.84));
  wsGeo.rotateX(-Math.PI / 2); // normal = +Y
  const windshield = new THREE.Mesh(wsGeo, tintGlass);
  windshield.position.set(0, 1.158, -0.535);
  windshield.rotation.x = -0.645; // tilts normal toward +Y / -Z (outward)
  chassis.add(windshield);

  // Cowl base + wipers
  const cowlGeo = track(new THREE.BoxGeometry(1.42, 0.04, 0.14));
  const cowl = new THREE.Mesh(cowlGeo, matteBlack);
  cowl.position.set(0, 0.90, -0.90);
  chassis.add(cowl);
  for (const wx of [-0.28, 0.18]) {
    const wiperGeo = track(new THREE.BoxGeometry(0.46, 0.016, 0.022));
    const wiper = new THREE.Mesh(wiperGeo, matteBlack);
    wiper.position.set(wx, 0.925, -0.86);
    wiper.rotation.y = 0.08;
    chassis.add(wiper);
  }

  // --- Rear Limo-Tinted Window (single-sided FrontSide pointing UP & BACKWARD!) ---
  const rwGeo = track(new THREE.PlaneGeometry(1.22, 0.88));
  rwGeo.rotateX(-Math.PI / 2); // normal = +Y
  const rearWindow = new THREE.Mesh(rwGeo, tintGlass);
  rearWindow.position.set(0, 1.165, 1.255);
  rearWindow.rotation.x = 0.54; // tilts normal toward +Y / +Z (outward)
  chassis.add(rearWindow);

  // --- Side Limo-Tinted Windows (single-sided outward normals!) + Shadowline Trim ---
  const buildSideWindowShape = (flipX: boolean): THREE.Shape => {
    const s = new THREE.Shape();
    const sx = flipX ? -1 : 1;
    s.moveTo(sx * -0.82, 0.89);
    s.lineTo(sx * 1.24, 0.92);
    s.quadraticCurveTo(sx * 1.22, 1.12, sx * 1.00, 1.28); // Hofmeister kink!
    s.quadraticCurveTo(sx * 0.82, 1.39, sx * 0.44, 1.39);
    s.lineTo(sx * -0.20, 1.39);
    s.quadraticCurveTo(sx * -0.56, 1.16, sx * -0.82, 0.89);
    s.closePath();
    return s;
  };
  // Left window (-X normal)
  const swLeftGeo = track(new THREE.ShapeGeometry(buildSideWindowShape(false)));
  swLeftGeo.rotateY(-Math.PI / 2);
  // Right window (+X normal)
  const swRightGeo = track(new THREE.ShapeGeometry(buildSideWindowShape(true)));
  swRightGeo.rotateY(Math.PI / 2);

  for (const side of [-1, 1]) {
    // Rotate inward around Z; compensate Y=+0.02 & X=side*0.892 so bottom sits flush on y=0.91 and top meets roof rail y=1.39!
    const winMesh = new THREE.Mesh(side === -1 ? swLeftGeo : swRightGeo, tintGlass);
    winMesh.rotation.z = side * 0.145;
    winMesh.position.set(side * 0.892, 0.02, 0);
    chassis.add(winMesh);

    // Gloss black B-pillar divider separating front & rear side windows (outer + inner trim)
    const bPillarGeo = track(new THREE.BoxGeometry(0.044, 0.48, 0.105));
    const bPillar = new THREE.Mesh(bPillarGeo, glossBlack);
    bPillar.position.set(side * 0.72, 1.155, 0.28);
    bPillar.rotation.z = side * 0.145;
    chassis.add(bPillar);

    // Gloss black Shadowline beltline trim strip under side windows
    const beltGeo = track(new THREE.BoxGeometry(0.036, 0.024, 2.08));
    const belt = new THREE.Mesh(beltGeo, glossBlack);
    belt.position.set(side * 0.768, 0.915, 0.24);
    belt.rotation.x = -0.015;
    chassis.add(belt);

    // White Side Mirrors on Gloss Black Stalks (exact photo match!)
    const stalkGeo = track(new THREE.BoxGeometry(0.11, 0.04, 0.075));
    const stalk = new THREE.Mesh(stalkGeo, glossBlack);
    stalk.position.set(side * 0.835, 0.945, -0.58);
    chassis.add(stalk);

    const capGeo = track(createRoundedBox(0.195, 0.105, 0.128, 0.032, 0.015, 2));
    const cap = new THREE.Mesh(capGeo, paintWhite);
    cap.position.set(side * 0.94, 0.985, -0.56);
    cap.rotation.y = side * -0.16;
    setShadow(cap, true, true);
    chassis.add(cap);

    const capBotGeo = track(new THREE.BoxGeometry(0.18, 0.02, 0.115));
    const capBot = new THREE.Mesh(capBotGeo, glossBlack);
    capBot.position.set(side * 0.94, 0.93, -0.56);
    capBot.rotation.y = side * -0.16;
    chassis.add(capBot);

    // Mirror LED turn signal strip
    const mirLedGeo = track(new THREE.BoxGeometry(0.12, 0.012, 0.012));
    const mirLed = new THREE.Mesh(mirLedGeo, fogLightMat);
    mirLed.position.set(side * 0.955, 0.98, -0.625);
    mirLed.rotation.y = side * -0.16;
    chassis.add(mirLed);
  }

  // --- Tilted-Up Dark Glass Sunroof (SIGNATURE DETAIL matching photo!) ---
  const srFrameGeo = track(new THREE.BoxGeometry(0.84, 0.026, 0.03));
  const srFrontF = new THREE.Mesh(srFrameGeo, matteBlack);
  srFrontF.position.set(0, 1.415, -0.155);
  chassis.add(srFrontF);
  const srRearF = new THREE.Mesh(srFrameGeo, matteBlack);
  srRearF.position.set(0, 1.415, 0.315);
  chassis.add(srRearF);

  const srGlassGeo = track(createRoundedBox(0.80, 0.022, 0.46, 0.018, 0.005, 2));
  const srGlass = new THREE.Mesh(srGlassGeo, sunroofGlass);
  srGlass.position.set(0, 1.456, 0.08);
  srGlass.rotation.x = 0.12; // popped/tilted up at rear just like the photo!
  setShadow(srGlass, true, true);
  chassis.add(srGlass);

  // =========================================================================
  // 5B. BMW F30 M SPORT INTERIOR COCKPIT (Dakota Leather, Brushed Aluminum,
  //     Estoril Blue Accent, Orange Ambient LED, 8.8" iDrive, Analog Gauges,
  //     3-Spoke M Steering Wheel, 6-Speed Manual Shifter, Bolstered Seats)
  // =========================================================================
  const dashMat = track(new THREE.MeshStandardMaterial({ color: 0x20252d, roughness: 0.72, metalness: 0.06 }));
  const leatherMat = track(new THREE.MeshStandardMaterial({ color: 0x252a33, roughness: 0.62, metalness: 0.08 }));
  const leatherTrimMat = track(new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.75, metalness: 0.05 }));
  const brushedAlumMat = track(new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.28, metalness: 0.85 }));
  const estorilBlueMat = track(new THREE.MeshStandardMaterial({ color: 0x1c69d4, roughness: 0.26, metalness: 0.55 }));
  const ambientOrangeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff8a24,
      emissive: 0xff6a10,
      emissiveIntensity: 1.55,
      roughness: 0.2,
    })
  );
  const needleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff4520,
      emissive: 0xff2b0a,
      emissiveIntensity: 1.7,
      roughness: 0.15,
    })
  );
  const clusterFaceMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: clusterTex,
      emissive: 0xffffff,
      emissiveMap: clusterTex,
      emissiveIntensity: 1.05,
      roughness: 0.16,
    })
  );
  const iDriveFaceMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iDriveTex,
      emissive: 0xffffff,
      emissiveMap: iDriveTex,
      emissiveIntensity: 0.78,
      roughness: 0.12,
    })
  );
  const climateFaceMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: climateTex,
      emissive: 0xffffff,
      emissiveMap: climateTex,
      emissiveIntensity: 0.65,
      roughness: 0.22,
    })
  );
  const shiftKnobTopMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: shiftKnobTex,
      emissive: 0x22262e,
      roughness: 0.2,
      metalness: 0.2,
    })
  );

  // --- Sculpted Driver-Oriented Dashboard ---
  const dashUpperGeo = track(createRoundedBox(1.44, 0.20, 0.44, 0.04, 0.02, 2));
  const dashUpper = new THREE.Mesh(dashUpperGeo, dashMat);
  dashUpper.position.set(0, 0.81, -0.64);
  chassis.add(dashUpper);

  // Lower knee bolster apron under dash
  const dashLowerGeo = track(new THREE.BoxGeometry(1.42, 0.22, 0.26));
  const dashLower = new THREE.Mesh(dashLowerGeo, leatherTrimMat);
  dashLower.position.set(0, 0.63, -0.68);
  chassis.add(dashLower);

  // Full-width Brushed Aluminum Hexagon Trim Strip + Estoril Blue M Sport accent line
  const alumStripGeo = track(createRoundedBox(1.38, 0.048, 0.045, 0.012, 0.006, 2));
  const alumStrip = new THREE.Mesh(alumStripGeo, brushedAlumMat);
  alumStrip.position.set(0, 0.775, -0.425);
  chassis.add(alumStrip);

  const blueStripGeo = track(new THREE.BoxGeometry(1.37, 0.012, 0.048));
  const blueStrip = new THREE.Mesh(blueStripGeo, estorilBlueMat);
  blueStrip.position.set(0, 0.748, -0.423);
  chassis.add(blueStrip);

  // Subtle BMW ambient orange fiber line tucked beneath dash trim
  const dashAmbientGeo = track(new THREE.BoxGeometry(1.34, 0.007, 0.022));
  const dashAmbient = new THREE.Mesh(dashAmbientGeo, ambientOrangeMat);
  dashAmbient.position.set(0, 0.738, -0.426);
  chassis.add(dashAmbient);

  // Air vents (left driver, twin center, right passenger)
  const ventFrameGeo = track(new THREE.BoxGeometry(0.11, 0.056, 0.032));
  for (const vx of [-0.58, -0.075, 0.075, 0.58]) {
    const vMesh = new THREE.Mesh(ventFrameGeo, matteBlack);
    vMesh.position.set(vx, 0.835, -0.425);
    chassis.add(vMesh);
    const vSliver = new THREE.Mesh(track(new THREE.BoxGeometry(0.088, 0.008, 0.036)), brushedAlumMat);
    vSliver.position.set(vx, 0.835, -0.423);
    chassis.add(vSliver);
  }

  // --- Driver Hooded Instrument Cluster + Live Analog Needles (x = -0.35) ---
  const binnacleGroup = new THREE.Group();
  binnacleGroup.position.set(-0.35, 0.964, -0.50);
  binnacleGroup.rotation.x = -0.06;

  const hoodArchGeo = track(createRoundedBox(0.365, 0.178, 0.135, 0.038, 0.015, 2));
  const hoodArch = new THREE.Mesh(hoodArchGeo, dashMat);
  hoodArch.position.set(0, 0.009, -0.048);
  binnacleGroup.add(hoodArch);

  const gaugePlaneGeo = track(new THREE.PlaneGeometry(0.318, 0.158));
  const gaugeFace = new THREE.Mesh(gaugePlaneGeo, clusterFaceMat);
  gaugeFace.position.set(0, 0.008, 0.022);
  binnacleGroup.add(gaugeFace);

  // Live animated speedometer & tachometer needles aligned to HD 1024x512 dial centers
  const makeNeedle = (cx: number, cy: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(cx, cy, 0.028);
    const barGeo = track(new THREE.BoxGeometry(0.007, 0.054, 0.004));
    barGeo.translate(0, 0.022, 0);
    const bar = new THREE.Mesh(barGeo, needleMat);
    pivot.add(bar);
    const capGeo = track(new THREE.CylinderGeometry(0.009, 0.009, 0.007, 14));
    capGeo.rotateX(Math.PI / 2);
    const cap = new THREE.Mesh(capGeo, brushedAlumMat);
    pivot.add(cap);
    return pivot;
  };
  const speedNeedle = makeNeedle(-0.0727, 0.008);
  const rpmNeedle = makeNeedle(0.0727, 0.008);
  binnacleGroup.add(speedNeedle, rpmNeedle);
  chassis.add(binnacleGroup);

  // --- Floating 8.8" Widescreen BMW iDrive Display (center dash) ---
  const idriveGrp = new THREE.Group();
  idriveGrp.position.set(0.02, 0.968, -0.53);
  idriveGrp.rotation.y = 0.08; // gently angled toward driver!
  idriveGrp.rotation.x = -0.06;

  const idriveCaseGeo = track(createRoundedBox(0.30, 0.128, 0.024, 0.012, 0.004, 2));
  const idriveCase = new THREE.Mesh(idriveCaseGeo, glossBlack);
  idriveGrp.add(idriveCase);
  const idriveScreenGeo = track(new THREE.PlaneGeometry(0.28, 0.109));
  const idriveScreen = new THREE.Mesh(idriveScreenGeo, iDriveFaceMat);
  idriveScreen.position.z = 0.013;
  idriveGrp.add(idriveScreen);
  chassis.add(idriveGrp);

  // --- Dual-Zone Climate & Radio Center Stack ---
  const stackGeo = track(new THREE.BoxGeometry(0.29, 0.16, 0.04));
  const stackMesh = new THREE.Mesh(stackGeo, [
    glossBlack,
    glossBlack,
    glossBlack,
    glossBlack,
    climateFaceMat,
    glossBlack,
  ]);
  stackMesh.position.set(0.0, 0.68, -0.425);
  stackMesh.rotation.x = -0.22;
  chassis.add(stackMesh);

  // Start / Stop engine button ring beside steering column
  const startBtnGeo = track(new THREE.CylinderGeometry(0.016, 0.016, 0.014, 16));
  startBtnGeo.rotateX(Math.PI / 2);
  const startBtn = new THREE.Mesh(startBtnGeo, brushedAlumMat);
  startBtn.position.set(-0.175, 0.775, -0.398);
  chassis.add(startBtn);

  // --- M Sport 3-Spoke Leather Steering Wheel (animated!) ---
  const steeringCol = new THREE.Group();
  steeringCol.position.set(-0.35, 0.808, -0.33);
  steeringCol.rotation.x = 0.24; // raised slightly while keeping both full dials readable!

  // Column shroud neatly tucked behind airbag boss
  const colGeo = track(new THREE.CylinderGeometry(0.042, 0.050, 0.17, 16));
  colGeo.rotateX(Math.PI / 2);
  const colMesh = new THREE.Mesh(colGeo, leatherTrimMat);
  colMesh.position.z = -0.115;
  steeringCol.add(colMesh);

  const stalkBarGeo = track(new THREE.BoxGeometry(0.11, 0.012, 0.016));
  const stalkL = new THREE.Mesh(stalkBarGeo, matteBlack);
  stalkL.position.set(-0.085, 0.02, -0.055);
  stalkL.rotation.z = -0.12;
  steeringCol.add(stalkL);
  const stalkR = new THREE.Mesh(stalkBarGeo, matteBlack);
  stalkR.position.set(0.085, 0.02, -0.055);
  stalkR.rotation.z = 0.12;
  steeringCol.add(stalkR);

  const steeringWheel = new THREE.Group();
  steeringCol.add(steeringWheel);

  // Thick contoured leather M Sport rim (balanced 0.150m radius keeps gauges readable!)
  const rimGeo = track(new THREE.TorusGeometry(0.150, 0.019, 14, 34));
  const rimMesh = new THREE.Mesh(rimGeo, leatherMat);
  steeringWheel.add(rimMesh);

  // Subtle Motorsport red 12-o'clock centering stripe
  const stripeGeo = track(new THREE.TorusGeometry(0.150, 0.0205, 8, 6, 0.13));
  const stripeMat = track(new THREE.MeshStandardMaterial({ color: 0xd92626, roughness: 0.4 }));
  const stripeMesh = new THREE.Mesh(stripeGeo, stripeMat);
  stripeMesh.rotation.z = Math.PI / 2 - 0.065;
  steeringWheel.add(stripeMesh);

  // Brushed aluminum split bottom spoke
  const botSpokeGeo = track(new THREE.BoxGeometry(0.018, 0.11, 0.016));
  const botSpokeL = new THREE.Mesh(botSpokeGeo, brushedAlumMat);
  botSpokeL.position.set(-0.018, -0.098, 0.0);
  botSpokeL.rotation.z = -0.08;
  steeringWheel.add(botSpokeL);
  const botSpokeR = new THREE.Mesh(botSpokeGeo, brushedAlumMat);
  botSpokeR.position.set(0.018, -0.098, 0.0);
  botSpokeR.rotation.z = 0.08;
  steeringWheel.add(botSpokeR);

  // Horizontal multifunction button spokes (left & right)
  const hSpokeGeo = track(createRoundedBox(0.11, 0.044, 0.022, 0.008, 0.004, 2));
  const hSpokeL = new THREE.Mesh(hSpokeGeo, leatherTrimMat);
  hSpokeL.position.set(-0.095, 0.005, 0.0);
  steeringWheel.add(hSpokeL);
  const hSpokeR = new THREE.Mesh(hSpokeGeo, leatherTrimMat);
  hSpokeR.position.set(0.095, 0.005, 0.0);
  steeringWheel.add(hSpokeR);

  // Silver multifunction control bezels
  const mfBezelGeo = track(new THREE.BoxGeometry(0.052, 0.024, 0.006));
  const mfL = new THREE.Mesh(mfBezelGeo, brushedAlumMat);
  mfL.position.set(-0.092, 0.006, 0.012);
  steeringWheel.add(mfL);
  const mfR = new THREE.Mesh(mfBezelGeo, brushedAlumMat);
  mfR.position.set(0.092, 0.006, 0.012);
  steeringWheel.add(mfR);

  // Round leather airbag center boss + BMW Roundel facing the driver!
  const bossGeo = track(new THREE.CylinderGeometry(0.062, 0.068, 0.046, 22));
  bossGeo.rotateX(Math.PI / 2);
  const bossMesh = new THREE.Mesh(bossGeo, leatherTrimMat);
  bossMesh.position.z = 0.012;
  steeringWheel.add(bossMesh);

  const wheelRoundelGeo = track(new THREE.CylinderGeometry(0.025, 0.025, 0.008, 20));
  wheelRoundelGeo.rotateX(Math.PI / 2);
  const wheelRoundel = new THREE.Mesh(wheelRoundelGeo, [chromeMat, roundelMat, roundelMat]);
  wheelRoundel.position.z = 0.036;
  steeringWheel.add(wheelRoundel);

  chassis.add(steeringCol);

  // --- Center Console Tunnel, Leather Shifter Boot & 6-Speed Manual Shifter ---
  const consoleGeo = track(createRoundedBox(0.30, 0.30, 1.38, 0.03, 0.016, 2));
  const consoleBody = new THREE.Mesh(consoleGeo, leatherTrimMat);
  consoleBody.position.set(0, 0.42, 0.14);
  chassis.add(consoleBody);

  // Brushed aluminum trim surround plate around manual shifter & iDrive controller
  const consolePlateGeo = track(new THREE.BoxGeometry(0.24, 0.018, 0.62));
  const consolePlate = new THREE.Mesh(consolePlateGeo, brushedAlumMat);
  consolePlate.position.set(0, 0.573, -0.10);
  chassis.add(consolePlate);

  // Dark leather shift boot gaiter pyramid
  const bootGeo = track(new THREE.CylinderGeometry(0.032, 0.072, 0.068, 8));
  const bootMesh = new THREE.Mesh(bootGeo, leatherMat);
  bootMesh.position.set(0, 0.605, -0.24);
  chassis.add(bootMesh);

  // Animated 6-Speed Manual Shifter Lever + M Sport H-Pattern Knob!
  const gearShifter = new THREE.Group();
  gearShifter.position.set(0, 0.58, -0.24);

  const shaftGeo = track(new THREE.CylinderGeometry(0.009, 0.012, 0.135, 12));
  shaftGeo.translate(0, 0.0675, 0);
  const shaftMesh = new THREE.Mesh(shaftGeo, chromeMat);
  gearShifter.add(shaftMesh);

  const knobGeo = track(new THREE.CylinderGeometry(0.025, 0.020, 0.064, 18));
  const knobMesh = new THREE.Mesh(knobGeo, leatherMat);
  knobMesh.position.set(0, 0.145, 0);
  gearShifter.add(knobMesh);

  const knobCapGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 18));
  const knobCap = new THREE.Mesh(knobCapGeo, [chromeMat, shiftKnobTopMat, leatherMat]);
  knobCap.position.set(0, 0.178, 0);
  knobCap.rotation.x = 0.08;
  gearShifter.add(knobCap);
  chassis.add(gearShifter);

  // Circular BMW iDrive Rotary Controller Dial
  const iDialRingGeo = track(new THREE.CylinderGeometry(0.032, 0.034, 0.022, 20));
  const iDialRing = new THREE.Mesh(iDialRingGeo, brushedAlumMat);
  iDialRing.position.set(0, 0.588, 0.04);
  chassis.add(iDialRing);
  const iDialTopGeo = track(new THREE.CylinderGeometry(0.026, 0.026, 0.008, 20));
  const iDialTop = new THREE.Mesh(iDialTopGeo, glossBlack);
  iDialTop.position.set(0, 0.60, 0.04);
  chassis.add(iDialTop);

  // Driving mode toggle buttons (SPORT / ECO PRO)
  const modeBtnGeo = track(new THREE.BoxGeometry(0.028, 0.012, 0.064));
  const modeBtn = new THREE.Mesh(modeBtnGeo, glossBlack);
  modeBtn.position.set(-0.075, 0.586, -0.05);
  chassis.add(modeBtn);

  // Animated Mechanical Handbrake Lever beside driver!
  const handbrakeLever = new THREE.Group();
  handbrakeLever.position.set(-0.095, 0.57, 0.18);
  const hbBarGeo = track(new THREE.BoxGeometry(0.026, 0.028, 0.19));
  hbBarGeo.translate(0, 0.02, -0.085);
  const hbBar = new THREE.Mesh(hbBarGeo, leatherMat);
  handbrakeLever.add(hbBar);
  const hbBtnGeo = track(new THREE.CylinderGeometry(0.008, 0.008, 0.02, 10));
  hbBtnGeo.rotateX(Math.PI / 2);
  const hbBtn = new THREE.Mesh(hbBtnGeo, chromeMat);
  hbBtn.position.set(0, 0.02, -0.185);
  handbrakeLever.add(hbBtn);
  chassis.add(handbrakeLever);

  // Center Dakota-leather padded armrest
  const armrestGeo = track(createRoundedBox(0.24, 0.10, 0.36, 0.03, 0.014, 2));
  const armrest = new THREE.Mesh(armrestGeo, leatherMat);
  armrest.position.set(0, 0.625, 0.38);
  chassis.add(armrest);

  // --- Inner Door Cards + Armrests + Orange Ambient LED Strips ---
  for (const side of [-1, 1]) {
    const cardGeo = track(new THREE.BoxGeometry(0.055, 0.52, 1.88));
    const card = new THREE.Mesh(cardGeo, dashMat);
    card.position.set(side * 0.71, 0.62, 0.14);
    chassis.add(card);

    const doorArmGeo = track(createRoundedBox(0.095, 0.055, 0.72, 0.018, 0.008, 2));
    const doorArm = new THREE.Mesh(doorArmGeo, leatherMat);
    doorArm.position.set(side * 0.675, 0.66, -0.10);
    chassis.add(doorArm);

    // Brushed aluminum door trim spear
    const doorTrimGeo = track(new THREE.BoxGeometry(0.024, 0.036, 0.92));
    const doorTrim = new THREE.Mesh(doorTrimGeo, brushedAlumMat);
    doorTrim.position.set(side * 0.68, 0.76, -0.12);
    chassis.add(doorTrim);

    // Classic BMW orange ambient fiber line along door card
    const doorAmbGeo = track(new THREE.BoxGeometry(0.014, 0.007, 0.90));
    const doorAmb = new THREE.Mesh(doorAmbGeo, ambientOrangeMat);
    doorAmb.position.set(side * 0.678, 0.736, -0.12);
    chassis.add(doorAmb);
  }

  // --- M Sport Bolstered Front Bucket Seats + Headrests ---
  const buildFrontSeat = (sx: number) => {
    const seat = new THREE.Group();
    seat.position.set(sx, 0.36, 0.10);

    // Cushion + thigh support extension
    const cushGeo = track(createRoundedBox(0.46, 0.11, 0.48, 0.035, 0.016, 2));
    const cush = new THREE.Mesh(cushGeo, leatherMat);
    seat.add(cush);

    // Seat base bolsters
    const bGeo = track(createRoundedBox(0.085, 0.10, 0.42, 0.025, 0.012, 2));
    for (const bs of [-1, 1]) {
      const bolster = new THREE.Mesh(bGeo, leatherTrimMat);
      bolster.position.set(bs * 0.20, 0.045, 0.01);
      bolster.rotation.z = bs * 0.26;
      seat.add(bolster);
    }

    // Recline seatback
    const backGrp = new THREE.Group();
    backGrp.position.set(0, 0.06, 0.20);
    backGrp.rotation.x = 0.22;

    const backGeo = track(createRoundedBox(0.44, 0.60, 0.11, 0.04, 0.018, 2));
    const back = new THREE.Mesh(backGeo, leatherMat);
    back.position.set(0, 0.28, 0);
    backGrp.add(back);

    // Upper shoulder bolsters
    const sbGeo = track(createRoundedBox(0.085, 0.48, 0.11, 0.025, 0.012, 2));
    for (const bs of [-1, 1]) {
      const sb = new THREE.Mesh(sbGeo, leatherTrimMat);
      sb.position.set(bs * 0.20, 0.26, -0.028);
      sb.rotation.y = bs * -0.25;
      backGrp.add(sb);
    }

    // Headrest + twin chrome posts
    const hrGeo = track(createRoundedBox(0.22, 0.17, 0.095, 0.03, 0.012, 2));
    const hr = new THREE.Mesh(hrGeo, leatherMat);
    hr.position.set(0, 0.69, -0.01);
    backGrp.add(hr);

    seat.add(backGrp);
    chassis.add(seat);
  };
  buildFrontSeat(-0.35);
  buildFrontSeat(0.35);

  // --- Rear Bench Seat + Headrests ---
  const rearCushGeo = track(createRoundedBox(1.30, 0.12, 0.44, 0.04, 0.018, 2));
  const rearCush = new THREE.Mesh(rearCushGeo, leatherMat);
  rearCush.position.set(0, 0.39, 0.78);
  chassis.add(rearCush);

  const rearBackGeo = track(createRoundedBox(1.30, 0.56, 0.12, 0.04, 0.018, 2));
  const rearBack = new THREE.Mesh(rearBackGeo, leatherMat);
  rearBack.position.set(0, 0.70, 0.99);
  rearBack.rotation.x = 0.20;
  chassis.add(rearBack);

  for (const hx of [-0.38, 0.38]) {
    const rhrGeo = track(createRoundedBox(0.21, 0.14, 0.09, 0.025, 0.01, 2));
    const rhr = new THREE.Mesh(rhrGeo, leatherMat);
    rhr.position.set(hx, 1.04, 1.03);
    chassis.add(rhr);
  }

  // --- Aluminum M Sport Footwell Pedals (Clutch, Brake, Organ Gas Pedal!) ---
  const pedalPlateMat = track(new THREE.MeshStandardMaterial({ color: 0xbac3cd, roughness: 0.28, metalness: 0.85 }));
  const makePedal = (px: number, py: number, pz: number, w: number, h: number, floorHinged = false): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(px, py, pz);
    const armGeo = track(new THREE.BoxGeometry(w * 0.32, h * 0.9, 0.014));
    const plateGeo = track(new THREE.BoxGeometry(w, h, 0.012));
    const arm = new THREE.Mesh(armGeo, matteBlack);
    const plate = new THREE.Mesh(plateGeo, pedalPlateMat);
    if (floorHinged) {
      arm.position.set(0, h * 0.45, -0.008);
      plate.position.set(0, h * 0.52, 0.008);
    } else {
      arm.position.set(0, -h * 0.45, -0.008);
      plate.position.set(0, -h * 0.65, 0.008);
    }
    pivot.add(arm, plate);
    chassis.add(pivot);
    return pivot;
  };
  const clutchPedal = makePedal(-0.49, 0.48, -0.71, 0.055, 0.095, false);
  const brakePedal = makePedal(-0.37, 0.48, -0.71, 0.068, 0.088, false);
  const gasPedal = makePedal(-0.24, 0.29, -0.68, 0.048, 0.165, true);

  // --- Interior Rearview Mirror hanging from windshield header ---
  const mirStemGeo = track(new THREE.BoxGeometry(0.022, 0.095, 0.026));
  const mirStem = new THREE.Mesh(mirStemGeo, matteBlack);
  mirStem.position.set(0, 1.32, -0.27);
  mirStem.rotation.x = 0.25;
  chassis.add(mirStem);
  const mirBodyGeo = track(createRoundedBox(0.22, 0.062, 0.032, 0.012, 0.005, 2));
  const mirBody = new THREE.Mesh(mirBodyGeo, matteBlack);
  mirBody.position.set(0, 1.265, -0.29);
  chassis.add(mirBody);
  const mirGlassGeo = track(new THREE.PlaneGeometry(0.20, 0.048));
  const mirGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x263242,
      metalness: 0.85,
      roughness: 0.08,
      clearcoat: 1.0,
      envMapIntensity: 1.2,
    })
  );
  const mirGlass = new THREE.Mesh(mirGlassGeo, mirGlassMat);
  mirGlass.position.set(0, 1.265, -0.273);
  chassis.add(mirGlass);

  // --- Alpine White Shark-Fin Roof Antenna ---
  const finShape = new THREE.Shape();
  finShape.moveTo(-0.08, 0);
  finShape.lineTo(0.08, 0);
  finShape.lineTo(0.055, 0.07);
  finShape.quadraticCurveTo(0.01, 0.08, -0.08, 0);
  const finGeo = track(
    new THREE.ExtrudeGeometry(finShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelSize: 0.008,
      bevelThickness: 0.008,
      bevelSegments: 2,
    })
  );
  finGeo.translate(0, 0, -0.018);
  finGeo.rotateY(-Math.PI / 2);
  const fin = new THREE.Mesh(finGeo, paintWhite);
  fin.position.set(0, 1.425, 0.72);
  setShadow(fin, true, true);
  chassis.add(fin);

  // =========================================================================
  // 6. REAR FASCIA — Trunk Lid, LCI L-Shaped Taillights, Yellow Plate,
  //    M Sport Diffuser & Twin Chrome Left Exhaust Tips
  // =========================================================================
  const trunkGeo = track(createRoundedBox(1.66, 0.12, 0.72, 0.08, 0.035, 3));
  const trunk = new THREE.Mesh(trunkGeo, paintWhite);
  trunk.position.set(0, 0.895, 1.88);
  trunk.rotation.x = 0.06;
  setShadow(trunk, true, true);
  chassis.add(trunk);

  // Rear BMW trunk roundel
  const rearRoundel = new THREE.Mesh(roundelGeo, [chromeMat, roundelMat, chromeMat]);
  rearRoundel.position.set(0, 0.875, 2.24);
  rearRoundel.rotation.x = Math.PI / 2 - 0.14;
  chassis.add(rearRoundel);

  // Yellow Turkish dealership rear plate ("AMG OTOMOTİV")
  const rearPlate = new THREE.Mesh(plateGeo, [
    matteBlack,
    matteBlack,
    matteBlack,
    matteBlack,
    plateMat, // +Z faces backward
    matteBlack,
  ]);
  rearPlate.position.set(0, 0.70, 2.22);
  chassis.add(rearPlate);

  // M Sport dark charcoal lower rear diffuser
  const diffGeo = track(createRoundedBox(1.42, 0.16, 0.14, 0.03, 0.015, 2));
  const diffuser = new THREE.Mesh(diffGeo, diffuserMat);
  diffuser.position.set(0, 0.27, 2.18);
  chassis.add(diffuser);

  // Twin brushed chrome exhaust tailpipes (left side, authentic F30 320i M Sport)
  const pipeGeo = track(new THREE.CylinderGeometry(0.038, 0.038, 0.22, 16));
  pipeGeo.rotateX(Math.PI / 2);
  const pipeHoleGeo = track(new THREE.CylinderGeometry(0.031, 0.031, 0.04, 14));
  pipeHoleGeo.rotateX(Math.PI / 2);
  for (const px of [-0.46, -0.555]) {
    const pipe = new THREE.Mesh(pipeGeo, chromeMat);
    pipe.position.set(px, 0.245, 2.21);
    chassis.add(pipe);
    const hole = new THREE.Mesh(pipeHoleGeo, matteBlack);
    hole.position.set(px, 0.245, 2.305);
    chassis.add(hole);
  }

  // L-Shaped F30 LCI Red LED Taillights + Reverse Strip + Brake Light Bars
  const brakeLightMats: THREE.MeshStandardMaterial[] = [brakeLightMat];
  for (const side of [-1, 1]) {
    const tlGroup = new THREE.Group();
    tlGroup.position.set(side * 0.56, 0.805, 2.195);
    tlGroup.rotation.y = side * 0.12;

    const tlHousingGeo = track(new THREE.BoxGeometry(0.48, 0.14, 0.12));
    const tlHousing = new THREE.Mesh(tlHousingGeo, tailRedMat);
    tlGroup.add(tlHousing);

    const barBotGeo = track(new THREE.BoxGeometry(0.44, 0.022, 0.02));
    const barBot = new THREE.Mesh(barBotGeo, brakeLightMat);
    barBot.position.set(0, -0.042, 0.056);
    tlGroup.add(barBot);

    const barTopGeo = track(new THREE.BoxGeometry(0.44, 0.020, 0.02));
    const barTop = new THREE.Mesh(barTopGeo, brakeLightMat);
    barTop.position.set(0, 0.040, 0.056);
    tlGroup.add(barTop);

    const sideVertGeo = track(new THREE.BoxGeometry(0.034, 0.105, 0.02));
    const sideVert = new THREE.Mesh(sideVertGeo, brakeLightMat);
    sideVert.position.set(side * 0.20, -0.002, 0.056);
    tlGroup.add(sideVert);

    const revGeo = track(new THREE.BoxGeometry(0.16, 0.022, 0.02));
    const rev = new THREE.Mesh(revGeo, reverseLightMat);
    rev.position.set(side * -0.10, -0.004, 0.058);
    tlGroup.add(rev);

    chassis.add(tlGroup);

    // Lower bumper red reflectors
    const reflGeo = track(new THREE.BoxGeometry(0.19, 0.022, 0.02));
    const refl = new THREE.Mesh(reflGeo, tailRedMat);
    refl.position.set(side * 0.66, 0.34, 2.205);
    refl.rotation.y = side * 0.16;
    chassis.add(refl);
  }

  // Center high-mount rear brake light strip
  const chmslGeo = track(new THREE.BoxGeometry(0.44, 0.022, 0.024));
  const chmsl = new THREE.Mesh(chmslGeo, brakeLightMat);
  chmsl.position.set(0, 1.385, 0.99);
  chassis.add(chmsl);

  // =========================================================================
  // 7. GLOSS BLACK 19" MULTI-SPOKE CONCAVE M PERFORMANCE ALLOY WHEELS
  //    Low-profile tires seated flush on y = 0 (radius = 0.328m)
  // =========================================================================
  const tireR = 0.328;
  const rimR = 0.252;
  const tireW = 0.255;

  const tireProfile = [
    new THREE.Vector2(rimR - 0.005, -tireW / 2 + 0.014),
    new THREE.Vector2(tireR - 0.018, -tireW / 2),
    new THREE.Vector2(tireR, -tireW / 2 + 0.024),
    new THREE.Vector2(tireR, tireW / 2 - 0.024),
    new THREE.Vector2(tireR - 0.018, tireW / 2),
    new THREE.Vector2(rimR - 0.005, tireW / 2 - 0.014),
    new THREE.Vector2(rimR - 0.012, -tireW / 2 + 0.014),
  ];
  const tireGeo = track(new THREE.LatheGeometry(tireProfile, 30));
  tireGeo.rotateZ(Math.PI / 2);

  const barrelGeo = track(new THREE.CylinderGeometry(rimR, rimR, tireW - 0.022, 28, 1, true));
  barrelGeo.rotateZ(Math.PI / 2);
  const rimEdgeGeo = track(new THREE.TorusGeometry(rimR - 0.006, 0.013, 8, 28));
  rimEdgeGeo.rotateY(Math.PI / 2);
  const hubGeo = track(new THREE.CylinderGeometry(0.056, 0.068, 0.08, 18));
  hubGeo.rotateZ(Math.PI / 2);
  const spokeGeo = track(new THREE.BoxGeometry(0.024, rimR - 0.048, 0.016));
  const discGeo = track(new THREE.CylinderGeometry(0.188, 0.188, 0.022, 24));
  discGeo.rotateZ(Math.PI / 2);
  const caliperGeo = track(new THREE.BoxGeometry(0.075, 0.145, 0.095));
  const centerCapGeo = track(new THREE.CylinderGeometry(0.028, 0.028, 0.014, 16));
  centerCapGeo.rotateZ(Math.PI / 2);

  const buildWheelAssembly = (side: -1 | 1): { spinGroup: THREE.Group; caliper: THREE.Mesh } => {
    const spinGroup = new THREE.Group();

    const tire = new THREE.Mesh(tireGeo, tireMat);
    setShadow(tire, true, true);
    spinGroup.add(tire);

    const barrel = new THREE.Mesh(barrelGeo, wheelBlackMat);
    spinGroup.add(barrel);

    const lip = new THREE.Mesh(rimEdgeGeo, wheelBlackMat);
    lip.position.x = side * (tireW / 2 - 0.014);
    spinGroup.add(lip);

    const hub = new THREE.Mesh(hubGeo, wheelBlackMat);
    hub.position.x = side * 0.052;
    spinGroup.add(hub);

    const cap = new THREE.Mesh(centerCapGeo, [chromeMat, roundelMat, roundelMat]);
    cap.position.x = side * 0.095;
    spinGroup.add(cap);

    // 14 thin split gloss-black spokes
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const spokePair = i % 2 === 0 ? 0.055 : -0.055;
      const sMesh = new THREE.Mesh(spokeGeo, wheelBlackMat);
      const midR = 0.136;
      sMesh.position.set(side * 0.096, Math.cos(ang) * midR, Math.sin(ang) * midR);
      sMesh.rotation.x = -ang;
      sMesh.rotation.z = side * 0.14;
      sMesh.rotation.y = spokePair;
      spinGroup.add(sMesh);
    }

    const disc = new THREE.Mesh(discGeo, rotorMat);
    disc.position.x = side * 0.025;
    spinGroup.add(disc);

    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(side * 0.032, 0.03, side * 0.132);

    return { spinGroup, caliper };
  };

  const trackHalf = 0.845; // crisp flush M Sport fitment matching the photo!
  const wheelCoords = {
    fl: { x: -trackHalf, z: -1.405 },
    fr: { x: trackHalf, z: -1.405 },
    rl: { x: -trackHalf, z: 1.405 },
    rr: { x: trackHalf, z: 1.405 },
  };

  const flPivot = new THREE.Group();
  flPivot.position.set(wheelCoords.fl.x, tireR, wheelCoords.fl.z);
  const flBuilt = buildWheelAssembly(-1);
  flPivot.add(flBuilt.spinGroup, flBuilt.caliper);
  root.add(flPivot);

  const frPivot = new THREE.Group();
  frPivot.position.set(wheelCoords.fr.x, tireR, wheelCoords.fr.z);
  const frBuilt = buildWheelAssembly(1);
  frPivot.add(frBuilt.spinGroup, frBuilt.caliper);
  root.add(frPivot);

  const rlPivot = new THREE.Group();
  rlPivot.position.set(wheelCoords.rl.x, tireR, wheelCoords.rl.z);
  const rlBuilt = buildWheelAssembly(-1);
  rlPivot.add(rlBuilt.spinGroup, rlBuilt.caliper);
  root.add(rlPivot);

  const rrPivot = new THREE.Group();
  rrPivot.position.set(wheelCoords.rr.x, tireR, wheelCoords.rr.z);
  const rrBuilt = buildWheelAssembly(1);
  rrPivot.add(rrBuilt.spinGroup, rrBuilt.caliper);
  root.add(rrPivot);

  return {
    root,
    chassis,
    wheelPivots: { fl: flPivot, fr: frPivot },
    wheelMeshes: {
      fl: flBuilt.spinGroup,
      fr: frBuilt.spinGroup,
      rl: rlBuilt.spinGroup,
      rr: rrBuilt.spinGroup,
    },
    interior: {
      steeringWheel,
      gearShifter,
      handbrakeLever,
      gasPedal,
      brakePedal,
      clutchPedal,
      speedNeedle,
      rpmNeedle,
    },
    brakeLightMats,
    reverseLightMat,
    headlightHaloMat,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
