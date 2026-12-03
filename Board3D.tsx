import { Suspense, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber/native';
import type { Square } from 'chess.js';
import Character from './Character';
import { squareToXZ, type Piece } from './pieces';

// All 64 square names: 'a8', 'b8' ... 'h1'.
const SQUARES = [8, 7, 6, 5, 4, 3, 2, 1].flatMap((rank) =>
  [...'abcdefgh'].map((file) => `${file}${rank}` as Square),
);

// Draws about 30 pictures a second. This keeps the phone cool and saves battery.
function FrameLimiter() {
  const invalidate = useThree((state) => state.invalidate); // "please draw again"
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    const timer = setInterval(() => invalidate(), 20); // in milliseconds
    return () => clearInterval(timer);
  }, [invalidate]);

  // Asking for errors makes us wait until the last picture is finished.
  // Without this, a slow phone gets more work than it can do and freezes.
  useFrame(() => {
    gl.getContext().getError();
  });
  return null;
}

type Props = {
  pieces: Piece[];
  selected: Square | null;
  targets: Square[];
  onSquarePress: (square: Square) => void;
};

export default function Board3D({ pieces, selected, targets, onSquarePress }: Props) {
  return (
    <Canvas
      shadows
      frameloop="demand"
      camera={{ position: [0, 13, 10.5], fov: 42 }}
      onCreated={({ gl }) => {
        // Skip settings that phones don't support. Without this, the terminal
        // fills up with "pixelStorei" messages and the app gets slower.
        const context = gl.getContext();
        const original = context.pixelStorei.bind(context);
        context.pixelStorei = (setting, value) => {
          if (setting === context.UNPACK_FLIP_Y_WEBGL) original(setting, value);
        };
      }}
    >
      <FrameLimiter />
      <ambientLight intensity={1.3} />
      <directionalLight
        position={[4, 9, 5]}
        intensity={2.4}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />

      {/* The wooden frame under the squares */}
      <mesh position={[0, -0.26, 0]} receiveShadow>
        <boxGeometry args={[8.6, 0.3, 8.6]} />
        <meshStandardMaterial color="#4A2E1B" roughness={0.6} />
      </mesh>

      {SQUARES.map((square) => {
        const [x, z] = squareToXZ(square);
        const isLight = (x + z) % 2 !== 0;
        let color = isLight ? '#E8CFA6' : '#8A5A34';
        if (square === selected) color = '#D9A93A';
        const occupied = pieces.some((p) => p.square === square && p.diesAfter === null);

        return (
          <group
            key={square}
            position={[x, 0, z]}
            onClick={(event) => {
              event.stopPropagation();
              onSquarePress(square);
            }}
          >
            <mesh position={[0, -0.05, 0]} receiveShadow>
              <boxGeometry args={[1, 0.1, 1]} />
              <meshStandardMaterial color={color} roughness={0.5} />
            </mesh>
            {/* An invisible box around a character, so you can tap its body */}
            {occupied && (
              <mesh position={[0, 0.45, 0]} visible={false}>
                <boxGeometry args={[0.6, 0.9, 0.6]} />
              </mesh>
            )}
            {targets.includes(square) && (
              <mesh position={[0, 0.02, 0]}>
                <cylinderGeometry args={[0.4, 0.4, 0.03, 32]} />
                <meshStandardMaterial color="#3F8F5B" />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Suspense waits until the 3D files are loaded */}
      <Suspense fallback={null}>
        {pieces.map((piece) => (
          <Character key={piece.id} piece={piece} />
        ))}
      </Suspense>
    </Canvas>
  );
}
