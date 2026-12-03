import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber/native';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Color, PieceSymbol } from 'chess.js';
import { ATTACK_TIME, FIGHT_GAP, squareToXZ, walkTime, type Piece } from './pieces';

// The model loader asks for the browser's name. A phone app has none, so we give one.
if (!navigator.userAgent) Object.assign(navigator, { userAgent: 'ReactNative' });

// The 3D model for each kind of piece. require() packs the file into the app.
const MODELS: Record<PieceSymbol, number> = {
  p: require('./assets/models/pawn.glb'),
  r: require('./assets/models/rook.glb'),
  n: require('./assets/models/knight.glb'),
  b: require('./assets/models/bishop.glb'),
  q: require('./assets/models/queen.glb'),
  k: require('./assets/models/king.glb'),
};

// The "paint" for each team: clothes, skin and armour colours in one picture.
const PAINT: Record<Color, number> = {
  w: require('./assets/models/white.jpg'),
  b: require('./assets/models/black.jpg'),
};

// How big each character is drawn.
const SIZES: Record<PieceSymbol, number> = {
  p: 0.6, r: 0.68, n: 0.5, b: 0.68, q: 0.72, k: 0.76,
};

// One trip from a square to another.
type Trip = { from: THREE.Vector3; to: THREE.Vector3; time: number; fights: boolean };

export default function Character({ piece }: { piece: Piece }) {
  // useLoader loads a file once and shares it between all characters.
  const model = useLoader(GLTFLoader, MODELS[piece.type] as unknown as string);
  const paint = useLoader(THREE.TextureLoader, PAINT[piece.color] as unknown as string);

  // Make this character's own copy, so each one can move differently.
  const { body, mixer, actions } = useMemo(() => {
    paint.flipY = false;
    paint.colorSpace = THREE.SRGBColorSpace;
    const body = clone(model.scene);
    body.traverse((part) => {
      if (part instanceof THREE.SkinnedMesh) {
        part.material = new THREE.MeshStandardMaterial({ map: paint, roughness: 0.65 });
        part.castShadow = true;
        part.frustumCulled = false; // skip a slow size check
      }
    });
    // The mixer plays animations: Idle, Walk, Attack and Death.
    const mixer = new THREE.AnimationMixer(body);
    const actions: Record<string, THREE.AnimationAction> = {};
    for (const clip of model.animations) actions[clip.name] = mixer.clipAction(clip);
    actions.Death.setLoop(THREE.LoopOnce, 1);
    actions.Death.clampWhenFinished = true; // stay on the ground
    return { body, mixer, actions };
  }, [model, paint]);

  // Refs remember values without redrawing. Good for things that change 60x a second.
  const group = useRef<THREE.Group>(null);
  const playing = useRef('');
  const trip = useRef<Trip | null>(null);
  const deadFor = useRef(0);
  const skipped = useRef({ frames: Math.floor(Math.random() * 2), time: 0 });

  const [x, z] = squareToXZ(piece.square);
  const start = useRef<[number, number, number]>([x, 0, z]); // only for the first draw
  const homeAngle = piece.color === 'w' ? Math.PI : 0; // look at the enemy

  // Blend smoothly from one animation to another.
  function play(name: string) {
    if (playing.current === name) return;
    actions[playing.current]?.fadeOut(0.2);
    actions[name].reset().fadeIn(0.2).play();
    playing.current = name;
  }

  // When the model is ready, start standing. Random start, so they don't move in sync.
  useEffect(() => {
    playing.current = '';
    play('Idle');
    actions.Idle.time = Math.random() * 2;
    return () => {
      mixer.stopAllAction();
    };
  }, [actions]);

  // When the square changes, start a trip from where we are now.
  useEffect(() => {
    const from = group.current!.position.clone().setY(0);
    const to = new THREE.Vector3(x, 0, z);
    if (from.distanceTo(to) > 0.01) {
      trip.current = { from, to, time: 0, fights: piece.fights };
    }
  }, [x, z]);

  // Runs before every picture is drawn. delta = seconds since the last one.
  useFrame((_, rawDelta) => {
    const me = group.current;
    if (!me) return;
    const delta = Math.min(rawDelta, 0.1);
    let angle = homeAngle;

    if (piece.diesAfter !== null) {
      // Captured: wait for the hit, fall down, then sink into the board.
      deadFor.current += delta;
      const fallen = deadFor.current - piece.diesAfter;
      if (fallen > 0) play('Death');
      if (fallen > 2) me.position.y = -(fallen - 2) * 0.6;
      if (fallen > 3) me.visible = false;
    } else if (trip.current) {
      const t = trip.current;
      t.time += delta;
      const distance = t.from.distanceTo(t.to);
      angle = Math.atan2(t.to.x - t.from.x, t.to.z - t.from.z);

      // Part 1: walk to the square, or stop just before the enemy.
      const firstPart = t.fights ? distance - FIGHT_GAP : distance;
      const firstTime = walkTime(firstPart);
      // Part 2: attack. Part 3: step onto the square.
      const attackEnd = firstTime + (t.fights ? ATTACK_TIME : 0);
      const lastTime = t.fights ? 0.6 : 0;

      let walked = firstPart;
      if (t.time < firstTime) {
        play('Walk');
        walked = firstPart * (t.time / firstTime);
      } else if (t.time < attackEnd) {
        play('Attack');
      } else if (t.time < attackEnd + lastTime) {
        play('Walk');
        walked += FIGHT_GAP * ((t.time - attackEnd) / lastTime);
      } else {
        walked = distance;
        trip.current = null;
        play('Idle');
      }
      me.position.lerpVectors(t.from, t.to, walked / distance);
      // Horses jump over the others.
      if (piece.type === 'n' && t.time < firstTime) {
        me.position.y = Math.sin((t.time / firstTime) * Math.PI) * 0.9;
      }
    }

    // Turn smoothly towards the angle, the short way round.
    const turn = Math.atan2(Math.sin(angle - me.rotation.y), Math.cos(angle - me.rotation.y));
    me.rotation.y += turn * Math.min(1, delta * 10);

    // Standing characters only update every 2nd frame. This saves a lot of battery.
    skipped.current.frames += 1;
    skipped.current.time += delta;
    if (playing.current !== 'Idle' || skipped.current.frames % 2 === 0) {
      mixer.update(skipped.current.time);
      skipped.current.time = 0;
    }
  });

  return (
    <group ref={group} position={start.current} rotation-y={homeAngle}>
      {/* primitive = "use this ready-made 3D object" */}
      <primitive object={body} scale={SIZES[piece.type]} />
    </group>
  );
}
