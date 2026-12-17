"use client";

import React, { Suspense, useRef, useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  OrbitControls,
  ContactShadows,
  Environment,
  useGLTF,
  useAnimations,
  Html,
} from "@react-three/drei";
import * as THREE from "three";

export type BotState = "idle" | "talking" | "thinking";

export type BotExpression =
  | "neutral"
  | "happy"
  | "excited"
  | "sad"
  | "crying"
  | "angry"
  | "confused"
  | "sleepy"
  | "surprised"
  | "asleep";

const EXPRESSION_COLORS: Record<BotExpression, string> = {
  neutral: "#38bdf8",
  happy: "#34d399",
  excited: "#facc15",
  sad: "#60a5fa",
  crying: "#3b82f6",
  angry: "#ef4444",
  confused: "#a78bfa",
  sleepy: "#94a3b8",
  surprised: "#f472b6",
  asleep: "#475569",
};

interface ProceduralBotProps {
  state: BotState;
  expression: BotExpression;
  primaryColor?: string;
}

/**
 * Built-in procedural 3D character so the viewport works out-of-the-box
 * before a custom Blender .glb model is uploaded.
 */
function ProceduralBot({
  state,
  expression,
  primaryColor = "#6366f1",
}: ProceduralBotProps) {
  const groupRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const jawRef = useRef<THREE.Mesh>(null);

  useFrame((clockState) => {
    const t = clockState.clock.getElapsedTime();

    if (groupRef.current) {
      const floatSpeed = expression === "excited" ? 3.5 : 1.8;
      const floatAmp = expression === "asleep" ? 0.015 : 0.06;
      groupRef.current.position.y = Math.sin(t * floatSpeed) * floatAmp;
    }

    if (headRef.current) {
      if (state === "thinking" || expression === "confused") {
        headRef.current.rotation.z = Math.sin(t * 2) * 0.14;
        headRef.current.rotation.y = Math.sin(t * 1.2) * 0.2;
      } else if (expression === "sleepy" || expression === "asleep") {
        headRef.current.rotation.x = THREE.MathUtils.lerp(
          headRef.current.rotation.x,
          0.25,
          0.1
        );
      } else {
        headRef.current.rotation.x = THREE.MathUtils.lerp(
          headRef.current.rotation.x,
          0,
          0.1
        );
        headRef.current.rotation.z = THREE.MathUtils.lerp(
          headRef.current.rotation.z,
          0,
          0.1
        );
        headRef.current.rotation.y = Math.sin(t * 0.8) * 0.08;
      }
    }

    if (jawRef.current) {
      if (state === "talking") {
        jawRef.current.scale.y = 0.6 + Math.abs(Math.sin(t * 14)) * 0.9;
      } else {
        jawRef.current.scale.y = THREE.MathUtils.lerp(
          jawRef.current.scale.y,
          0.35,
          0.2
        );
      }
    }
  });

  const eyeColor =
    state === "thinking"
      ? "#f59e0b"
      : state === "talking"
        ? "#34d399"
        : EXPRESSION_COLORS[expression];

  return (
    <group ref={groupRef} position={[0, 0.9, 0]}>
      {/* Torso */}
      <mesh position={[0, -0.45, 0]} castShadow>
        <capsuleGeometry args={[0.32, 0.45, 16, 32]} />
        <meshStandardMaterial
          color={primaryColor}
          roughness={0.3}
          metalness={0.4}
        />
      </mesh>

      {/* Head Group */}
      <group ref={headRef} position={[0, 0.28, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.62, 0.5, 0.52]} />
          <meshStandardMaterial
            color="#1e293b"
            roughness={0.25}
            metalness={0.6}
          />
        </mesh>

        {/* Visor / Faceplate */}
        <mesh position={[0, 0.02, 0.265]}>
          <planeGeometry args={[0.5, 0.34]} />
          <meshStandardMaterial color="#0f172a" roughness={0.1} metalness={0.8} />
        </mesh>

        {/* Left Eye */}
        <mesh position={[-0.12, 0.06, 0.27]}>
          <sphereGeometry args={[0.045, 16, 16]} />
          <meshStandardMaterial
            color={eyeColor}
            emissive={eyeColor}
            emissiveIntensity={2}
          />
        </mesh>

        {/* Right Eye */}
        <mesh position={[0.12, 0.06, 0.27]}>
          <sphereGeometry args={[0.045, 16, 16]} />
          <meshStandardMaterial
            color={eyeColor}
            emissive={eyeColor}
            emissiveIntensity={2}
          />
        </mesh>

        {/* Mouth / Voice Bar */}
        <mesh ref={jawRef} position={[0, -0.07, 0.27]}>
          <boxGeometry args={[0.2, 0.05, 0.02]} />
          <meshStandardMaterial
            color={eyeColor}
            emissive={eyeColor}
            emissiveIntensity={1.5}
          />
        </mesh>

        {/* Antenna */}
        <mesh position={[0, 0.33, 0]}>
          <cylinderGeometry args={[0.015, 0.015, 0.16, 12]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.43, 0]}>
          <sphereGeometry args={[0.04, 16, 16]} />
          <meshStandardMaterial
            color={eyeColor}
            emissive={eyeColor}
            emissiveIntensity={2}
          />
        </mesh>
      </group>
    </group>
  );
}

interface CustomGLBModelProps {
  url: string;
  state: BotState;
  expression: BotExpression;
}

/**
 * Loads a Blender-exported .glb/.gltf model and plays matching animations
 * (e.g., "Idle", "Talking", "Happy", "Excited") if present in the file.
 */
function CustomGLBModel({ url, state, expression }: CustomGLBModelProps) {
  const { scene, animations } = useGLTF(url);
  const { actions, names } = useAnimations(animations, scene);

  useEffect(() => {
    if (!names.length) return;
    const targetName =
      names.find((n) => n.toLowerCase().includes(expression)) ??
      names.find((n) => n.toLowerCase().includes(state)) ??
      names[0];

    const action = actions[targetName];
    if (action) {
      action.reset().fadeIn(0.25).play();
      return () => {
        action.fadeOut(0.25);
      };
    }
  }, [actions, names, state, expression]);

  return <primitive object={scene} />;
}

interface CharacterStageProps {
  modelUrl?: string | null;
  botState?: BotState;
  expression?: BotExpression;
  primaryColor?: string;
}

export default function CharacterStage({
  modelUrl = null,
  botState = "idle",
  expression = "neutral",
  primaryColor = "#6366f1",
}: CharacterStageProps) {
  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl bg-gradient-to-b from-slate-900 via-slate-950 to-black border border-slate-800">
      <Canvas shadows camera={{ position: [0, 1.4, 3.2], fov: 42 }}>
        <ambientLight intensity={0.5} />
        <directionalLight
          position={[4, 6, 4]}
          intensity={1.5}
          castShadow
          shadow-mapSize={[1024, 1024]}
        />
        <pointLight position={[-3, 2, -2]} intensity={0.8} color="#818cf8" />

        <Suspense
          fallback={
            <Html center>
              <div className="rounded-lg bg-slate-900/90 px-4 py-2 text-sm text-slate-200 border border-slate-700">
                Loading 3D Character...
              </div>
            </Html>
          }
        >
          {modelUrl ? (
            <CustomGLBModel
              url={modelUrl}
              state={botState}
              expression={expression}
            />
          ) : (
            <ProceduralBot
              state={botState}
              expression={expression}
              primaryColor={primaryColor}
            />
          )}
          <Environment preset="city" />
        </Suspense>

        <ContactShadows
          position={[0, 0, 0]}
          opacity={0.55}
          scale={6}
          blur={2.2}
          far={4}
        />

        <OrbitControls
          enablePan={false}
          minDistance={1.8}
          maxDistance={6}
          minPolarAngle={Math.PI / 4}
          maxPolarAngle={Math.PI / 2}
          target={[0, 0.9, 0]}
        />
      </Canvas>
    </div>
  );
}
