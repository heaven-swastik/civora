import React, { useEffect, useRef } from "react";
import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ArchEnvironment } from "./ArchBuildings";
import { LivingResidents } from "./LivingResidents";
import { CinematicRain, FloodWaterShader } from "./WeatherAndWater";
import type {
  CameraPreset,
  MPBuilding,
  MPDrainCell,
  MPIncident,
  MPResident,
  MPRoad,
  MasterplanData,
  SimSnapshot,
} from "./types";

interface SceneProps {
  masterplan: MasterplanData;
  snapshot: SimSnapshot;
  cameraPreset: CameraPreset;
  cameraTrigger: number;
  activeIncident: MPIncident | null;
  selectedId: string | null;
  simPlaying: boolean;
  simSpeed: number;
  onSelectBuilding: (b: MPBuilding) => void;
  onSelectRoad: (r: MPRoad) => void;
  onSelectDrain: (d: MPDrainCell) => void;
  onSelectResident: (r: MPResident) => void;
}

const CameraDirector: React.FC<{
  preset: CameraPreset;
  trigger: number;
  activeIncident: MPIncident | null;
  controlsRef: React.RefObject<any>;
}> = ({ preset, trigger, activeIncident, controlsRef }) => {
  const { camera } = useThree();
  const goalPos = useRef<THREE.Vector3>(new THREE.Vector3(76, 56, 86));
  const goalTgt = useRef<THREE.Vector3>(new THREE.Vector3(6, 2, 0));
  const lerping = useRef(true);

  useEffect(() => {
    if (preset === "street") {
      goalPos.current.set(-14, 10, 32);
      goalTgt.current.set(16, 4.5, 4);
    } else if (preset === "incident" && activeIncident) {
      goalPos.current.set(activeIncident.x + 28, 22, activeIncident.z + 32);
      goalTgt.current.set(activeIncident.x, 1.5, activeIncident.z);
    } else {
      goalPos.current.set(76, 56, 86);
      goalTgt.current.set(6, 2, 0);
    }
    lerping.current = true;
  }, [preset, trigger, activeIncident?.id]);

  useFrame((_, rawDt) => {
    if (!lerping.current || !controlsRef.current) return;
    const dt = Math.min(rawDt, 0.05);
    camera.position.lerp(goalPos.current, dt * 2.4);
    controlsRef.current.target.lerp(goalTgt.current, dt * 2.8);
    if (camera.position.distanceTo(goalPos.current) < 0.35) {
      lerping.current = false;
    }
  });

  return null;
};

export const MasterplanCanvas: React.FC<SceneProps> = (props) => {
  const controlsRef = useRef<any>(null);
  const { snapshot, masterplan } = props;
  const isNight = snapshot.time_of_day === "night";
  const isEvening = snapshot.time_of_day === "evening";
  const raining = snapshot.rain_mm_hr > 5;
  const wetness = snapshot.rain_mm_hr > 60 ? 1.0 : snapshot.rain_mm_hr > 15 ? 0.55 : 0.0;

  const skyHex = isNight
    ? "#1a2230"
    : isEvening
    ? "#585252"
    : raining
    ? "#8f9aa4"
    : "#cfd9e0";

  const sunColor = isNight ? "#a5bcd6" : isEvening ? "#f0b984" : raining ? "#e2e8f0" : "#fff7e8";
  const sunIntensity = isNight ? 0.65 : isEvening ? 1.55 : raining ? 1.35 : 2.25;

  return (
    <div className="absolute inset-0 z-0 isolate">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [76, 56, 86], fov: 40, near: 0.5, far: 480 }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: isNight ? 1.18 : 1.24,
        }}
      >
        <color attach="background" args={[skyHex]} />
        <fog attach="fog" args={[skyHex, 150, 320]} />

        <ambientLight intensity={isNight ? 0.25 : 0.45} />
        <hemisphereLight args={[sunColor, "#6c6d66", isNight ? 0.65 : 1.28]} />
        <directionalLight
          position={[isNight ? -45 : 70, isNight ? 55 : 88, 60]}
          intensity={sunIntensity}
          color={sunColor}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-95}
          shadow-camera-right={95}
          shadow-camera-top={85}
          shadow-camera-bottom={-85}
          shadow-bias={-0.0005}
        />

        <ArchEnvironment
          buildings={masterplan.buildings}
          plaza={masterplan.plaza}
          nodes={masterplan.nodes}
          roads={snapshot.roads}
          isNight={isNight}
          wetness={wetness}
          clinicOpen={snapshot.preset_visuals.clinic_24x7}
          retentionPark={snapshot.preset_visuals.retention_park}
          elevatedCorridor={snapshot.preset_visuals.elevated_corridor}
          selectedId={props.selectedId}
          onSelectBuilding={props.onSelectBuilding}
          onSelectRoad={props.onSelectRoad}
        />

        <FloodWaterShader
          cells={snapshot.drain_cells}
          isNight={isNight}
          raining={raining}
          onSelectCell={props.onSelectDrain}
        />

        <LivingResidents
          residents={snapshot.residents}
          activeIncident={props.activeIncident}
          selectedResidentId={props.selectedId}
          onSelectResident={props.onSelectResident}
          simPlaying={props.simPlaying}
          simSpeed={props.simSpeed}
        />

        <CinematicRain rainMmHr={snapshot.rain_mm_hr} />

        <OrbitControls
          ref={controlsRef}
          enableDamping
          dampingFactor={0.07}
          maxPolarAngle={Math.PI / 2.08}
          minDistance={16}
          maxDistance={190}
        />
        <CameraDirector
          preset={props.cameraPreset}
          trigger={props.cameraTrigger}
          activeIncident={props.activeIncident}
          controlsRef={controlsRef}
        />
      </Canvas>
    </div>
  );
};
