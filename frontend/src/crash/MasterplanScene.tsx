import React, { useEffect, useRef } from "react";
import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ArchEnvironment } from "./ArchBuildings";
import { CivicNervousSystem } from "./CivicNervousSystem";
import { LivingResidents, type ThoughtBubble } from "./LivingResidents";
import { CinematicRain, FloodWaterShader } from "./WeatherAndWater";
import type {
  CameraPreset,
  CitizenConfirmation,
  CitizenReport,
  MPBuilding,
  MPDrainCell,
  MPIncident,
  MPResident,
  MPRoad,
  MasterplanData,
  ParentHub,
  SimSnapshot,
  WorkOrderTarget,
  WorkflowStage,
} from "./types";

interface SceneProps {
  masterplan: MasterplanData;
  snapshot: SimSnapshot;
  workflowStage: WorkflowStage;
  parentHub: ParentHub;
  citizenReports: CitizenReport[];
  workOrderTargets: WorkOrderTarget[];
  citizenConfirmations: CitizenConfirmation[];
  showingExtreme: boolean;
  stormMinute: number;
  waterOverrideDepths?: Record<string, number> | null;
  cameraPreset: CameraPreset;
  cameraTrigger: number;
  activeFocusTarget?: { x: number; z: number; zoom?: string } | null;
  followedResidentId?: string | null;
  followedThought?: ThoughtBubble | null;
  actionOverrides?: Record<string, string>;
  snapShowcaseSeq?: number;
  autoFollow?: boolean;
  onUserOrbit?: () => void;
  forceSosArc?: { x: number; z: number; name: string } | null;
  activeIncident: MPIncident | null;
  selectedId: string | null;
  simPlaying: boolean;
  simSpeed: number;
  retentionApproved: boolean;
  retentionGhost: boolean;
  boardwalkApproved: boolean;
  boardwalkGhost: boolean;
  corridorApproved: boolean;
  corridorGhost: boolean;
  onSelectBuilding: (b: MPBuilding) => void;
  onSelectRoad: (r: MPRoad) => void;
  onSelectDrain: (d: MPDrainCell) => void;
  onSelectResident: (r: MPResident) => void;
  onFocusCoords: (x: number, z: number, residentId?: string) => void;
  onDispatchToMunicipality: () => void;
}

/** Check whether a 3D camera sightline from (cx, cy, cz) -> (tx, 2, tz) clips any building AABB. */
function sightlineBlockedByBuilding(
  cx: number, cy: number, cz: number,
  tx: number, tz: number,
  buildings: MPBuilding[]
): boolean {
  const steps = 10;
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const px = cx + (tx - cx) * t;
    const pz = cz + (tz - cz) * t;
    const py = cy + (2.0 - cy) * t;
    for (const b of buildings) {
      const h = b.floors * b.floor_h + 2.5;
      if (py > h) continue;
      if (Math.abs(px - b.x) < b.w / 2 + 2.8 && Math.abs(pz - b.z) < b.d / 2 + 2.8) {
        return true;
      }
    }
  }
  return false;
}

const CameraDirector: React.FC<{
  preset: CameraPreset;
  trigger: number;
  activeFocusTarget?: { x: number; z: number; zoom?: string } | null;
  followedResidentId?: string | null;
  snapShowcaseSeq?: number;
  autoFollow?: boolean;
  buildings: MPBuilding[];
  livePosRef: React.MutableRefObject<Record<string, [number, number]>>;
  onUserOrbit?: () => void;
  forceSosArc?: { x: number; z: number; name: string } | null;
  activeIncident: MPIncident | null;
  controlsRef: React.RefObject<any>;
}> = ({ preset, trigger, activeFocusTarget, followedResidentId, snapShowcaseSeq = 0, autoFollow, buildings, livePosRef, onUserOrbit, activeIncident, controlsRef }) => {
  const { camera } = useThree();
  const goalPos = useRef<THREE.Vector3>(new THREE.Vector3(110, 76, 126));
  const goalTgt = useRef<THREE.Vector3>(new THREE.Vector3(12, 2, 4));
  const lerping = useRef(true);

  useEffect(() => {
    if (snapShowcaseSeq > 0 && controlsRef.current) {
      camera.position.set(84, 58, 96);
      controlsRef.current.target.set(16, 2, 4);
      controlsRef.current.update();
      lerping.current = false;
    }
  }, [snapShowcaseSeq, camera, controlsRef]);

  useEffect(() => {
    if (followedResidentId && autoFollow) {
      lerping.current = false;
      return;
    }
    if (activeFocusTarget) {
      const { x, z, zoom } = activeFocusTarget;
      if (zoom === "clinic_lane") {
        goalPos.current.set(x + 28, 22, z + 30);
        goalTgt.current.set(x, 2, z);
      } else if (zoom === "drain") {
        goalPos.current.set(x + 26, 22, z + 28);
        goalTgt.current.set(x, 1.2, z);
      } else {
        goalPos.current.set(128, 92, 148);
        goalTgt.current.set(6, 2, 0);
      }
      lerping.current = true;
      return;
    }
    if (preset === "street") {
      goalPos.current.set(-14, 10, 32);
      goalTgt.current.set(16, 4.5, 4);
    } else if (preset === "drain") {
      goalPos.current.set(38, 22, 34);
      goalTgt.current.set(14, 1.2, 8);
    } else if (preset === "clinic_lane") {
      goalPos.current.set(72, 22, 24);
      goalTgt.current.set(44, 2, -7);
    } else if (preset === "party_blvd") {
      goalPos.current.set(138, 34, 62);
      goalTgt.current.set(82, 3, 14);
    } else if (preset === "incident" && activeIncident) {
      goalPos.current.set(activeIncident.x + 28, 22, activeIncident.z + 32);
      goalTgt.current.set(activeIncident.x, 1.5, activeIncident.z);
    } else {
      goalPos.current.set(128, 92, 148);
      goalTgt.current.set(6, 2, 0);
    }
    lerping.current = true;
  }, [preset, trigger, activeFocusTarget?.x, activeFocusTarget?.z, activeFocusTarget?.zoom, activeIncident?.id, followedResidentId, autoFollow]);

  useEffect(() => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const stopLerp = () => {
      lerping.current = false;
      onUserOrbit?.();
    };
    ctrl.addEventListener("start", stopLerp);
    return () => ctrl.removeEventListener("start", stopLerp);
  }, [controlsRef, onUserOrbit]);

  useFrame((_, rawDt) => {
    if (!controlsRef.current) return;
    const dt = Math.min(rawDt, 0.05);

    if (autoFollow && followedResidentId) {
      const p = livePosRef.current[followedResidentId];
      if (p) {
        const tx = p[0], tz = p[1];
        // Building-aware unobstructed camera guard: test 8 azimuths, else elevate over rooftops!
        let bestX = tx + 22, bestY = 20, bestZ = tz + 24;
        const radius = 30;
        const angles = [0.75, 0.0, 1.5, 2.3, 3.14, 3.9, 4.7, 5.5];
        let foundClear = false;
        for (const a of angles) {
          const cx = tx + Math.cos(a) * radius;
          const cz = tz + Math.sin(a) * radius;
          if (!sightlineBlockedByBuilding(cx, 20, cz, tx, tz, buildings)) {
            bestX = cx; bestY = 20; bestZ = cz;
            foundClear = true;
            break;
          }
        }
        if (!foundClear) {
          // Surrounded by towers -> lift camera gracefully above rooftops!
          bestX = tx + 18; bestY = 38; bestZ = tz + 20;
        }
        camera.position.x = THREE.MathUtils.damp(camera.position.x, bestX, 2.8, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, bestY, 2.8, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, bestZ, 2.8, dt);
        controlsRef.current.target.x = THREE.MathUtils.damp(controlsRef.current.target.x, tx, 3.8, dt);
        controlsRef.current.target.y = THREE.MathUtils.damp(controlsRef.current.target.y, 2.2, 3.8, dt);
        controlsRef.current.target.z = THREE.MathUtils.damp(controlsRef.current.target.z, tz, 3.8, dt);
        return;
      }
    }

    if (!lerping.current) return;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, goalPos.current.x, 3.2, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, goalPos.current.y, 3.2, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, goalPos.current.z, 3.2, dt);
    controlsRef.current.target.x = THREE.MathUtils.damp(controlsRef.current.target.x, goalTgt.current.x, 3.5, dt);
    controlsRef.current.target.y = THREE.MathUtils.damp(controlsRef.current.target.y, goalTgt.current.y, 3.5, dt);
    controlsRef.current.target.z = THREE.MathUtils.damp(controlsRef.current.target.z, goalTgt.current.z, 3.5, dt);
    if (camera.position.distanceTo(goalPos.current) < 0.35) {
      lerping.current = false;
    }
  });

  return null;
};

export const MasterplanCanvas: React.FC<SceneProps> = (props) => {
  const controlsRef = useRef<any>(null);
  const livePosRef = useRef<Record<string, [number, number]>>({});
  const { snapshot, masterplan } = props;
  const isNight = snapshot.time_of_day === "night";
  const isEvening = snapshot.time_of_day === "evening";
  const raining = snapshot.rain_mm_hr > 5;
  const wetness = snapshot.rain_mm_hr > 60 ? 1.0 : snapshot.rain_mm_hr > 15 ? 0.55 : 0.0;

  const skyHex = isNight ? "#1a2230" : isEvening ? "#585252" : raining ? "#8f9aa4" : "#cfd9e0";
  const sunColor = isNight ? "#a5bcd6" : isEvening ? "#f0b984" : raining ? "#e2e8f0" : "#fff7e8";
  const sunIntensity = isNight ? 0.65 : isEvening ? 1.55 : raining ? 1.35 : 2.25;

  return (
    <div className="absolute inset-0 z-0 isolate">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [128, 92, 148], fov: 40, near: 0.5, far: 680 }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: isNight ? 1.18 : 1.24,
        }}
      >
        <color attach="background" args={[skyHex]} />
        <fog attach="fog" args={[skyHex, 210, 440]} />
        <ambientLight intensity={isNight ? 0.28 : 0.48} />
        <hemisphereLight args={[sunColor, "#6c6d66", isNight ? 0.65 : 1.28]} />
        <directionalLight
          position={[isNight ? -65 : 95, isNight ? 70 : 112, 82]}
          intensity={sunIntensity}
          color={sunColor}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-145}
          shadow-camera-right={145}
          shadow-camera-top={125}
          shadow-camera-bottom={-125}
          shadow-bias={-0.0005}
        />

        <ArchEnvironment
          buildings={masterplan.buildings}
          plaza={masterplan.plaza}
          nodes={masterplan.nodes}
          roads={snapshot.roads}
          isNight={isNight}
          wetness={wetness}
          clinicOpen={snapshot.preset_visuals.clinic_open}
          retentionApproved={props.retentionApproved}
          retentionGhost={props.retentionGhost}
          boardwalkApproved={props.boardwalkApproved}
          boardwalkGhost={props.boardwalkGhost}
          corridorApproved={props.corridorApproved}
          corridorGhost={props.corridorGhost}
          selectedId={props.selectedId}
          onSelectBuilding={props.onSelectBuilding}
          onSelectRoad={props.onSelectRoad}
        />

        <FloodWaterShader
          cells={snapshot.drain_cells}
          overrideDepths={props.waterOverrideDepths}
          isNight={isNight}
          raining={raining}
          onSelectCell={props.onSelectDrain}
        />

        <LivingResidents
          residents={snapshot.residents}
          activeIncident={props.activeIncident}
          selectedResidentId={props.selectedId}
          followedResidentId={props.followedResidentId}
          followedThought={props.followedThought}
          actionOverrides={props.actionOverrides}
          livePosRef={livePosRef}
          confirmedIds={
            props.workflowStage === "COUNTERFACTUAL" && !props.showingExtreme
              ? props.citizenConfirmations.filter((c) => c.status === "CONFIRMED").map((c) => c.resident_id)
              : []
          }
          onSelectResident={props.onSelectResident}
          simPlaying={props.simPlaying}
          simSpeed={props.simSpeed}
        />

        <CivicNervousSystem
          stage={props.workflowStage}
          parentHub={props.parentHub}
          citizenReports={props.citizenReports}
          workOrderTargets={props.workOrderTargets}
          citizenConfirmations={props.citizenConfirmations}
          showingExtreme={props.showingExtreme}
          stormMinute={props.stormMinute}
          forceSosArc={props.forceSosArc}
          onFocusCoords={props.onFocusCoords}
          onDispatchToMunicipality={props.onDispatchToMunicipality}
        />

        <CinematicRain rainMmHr={snapshot.rain_mm_hr} />

        <OrbitControls
          ref={controlsRef}
          enableDamping
          dampingFactor={0.07}
          maxPolarAngle={Math.PI / 2.08}
          minDistance={16}
          maxDistance={270}
        />
        <CameraDirector
          preset={props.cameraPreset}
          trigger={props.cameraTrigger}
          activeFocusTarget={props.activeFocusTarget}
          followedResidentId={props.followedResidentId}
          snapShowcaseSeq={props.snapShowcaseSeq}
          autoFollow={props.autoFollow}
          buildings={masterplan.buildings}
          livePosRef={livePosRef}
          onUserOrbit={props.onUserOrbit}
          activeIncident={props.activeIncident}
          controlsRef={controlsRef}
        />
      </Canvas>
    </div>
  );
};
