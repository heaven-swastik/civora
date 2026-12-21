import React, { useMemo, useRef } from "react";
import { Html, Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type {
  CitizenConfirmation,
  CitizenReport,
  ParentHub,
  WorkOrderTarget,
  WorkflowStage,
} from "./types";

interface Props {
  stage: WorkflowStage;
  parentHub: ParentHub;
  citizenReports: CitizenReport[];
  workOrderTargets: WorkOrderTarget[];
  citizenConfirmations: CitizenConfirmation[];
  showingExtreme: boolean;
  stormMinute: number;
  forceSosArc?: { x: number; z: number; name: string } | null;
  onFocusCoords: (x: number, z: number, residentId?: string) => void;
  onDispatchToMunicipality: () => void;
}

const SignalArc: React.FC<{
  from: [number, number, number];
  to: [number, number, number];
  color: string;
  apexY: number;
  speed?: number;
  phaseOffset?: number;
  dashed?: boolean;
}> = ({ from, to, color, apexY, speed = 0.42, phaseOffset = 0, dashed = false }) => {
  const pulseRef = useRef<THREE.Mesh>(null);

  const { curve, points } = useMemo(() => {
    const p0 = new THREE.Vector3(...from);
    const p2 = new THREE.Vector3(...to);
    const mid = new THREE.Vector3((p0.x + p2.x) / 2, apexY, (p0.z + p2.z) / 2);
    const c = new THREE.QuadraticBezierCurve3(p0, mid, p2);
    return { curve: c, points: c.getPoints(28) };
  }, [from[0], from[1], from[2], to[0], to[1], to[2], apexY]);

  useFrame(({ clock }) => {
    if (!pulseRef.current) return;
    const t = (clock.elapsedTime * speed + phaseOffset) % 1;
    const p = curve.getPoint(t);
    pulseRef.current.position.copy(p);
  });

  return (
    <group>
      <Line
        points={points}
        color={color}
        lineWidth={dashed ? 1.8 : 2.3}
        transparent
        opacity={0.78}
        dashed={dashed}
        dashSize={1.4}
        gapSize={1.0}
      />
      <mesh ref={pulseRef}>
        <sphereGeometry args={[0.58, 12, 12]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  );
};

export const CivicNervousSystem: React.FC<Props> = ({
  stage,
  parentHub,
  citizenReports,
  workOrderTargets,
  citizenConfirmations,
  showingExtreme,
  stormMinute,
  forceSosArc,
  onFocusCoords,
  onDispatchToMunicipality,
}) => {
  const haloRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (haloRef.current) {
      haloRef.current.rotation.z = clock.elapsedTime * 0.45;
      haloRef.current.position.y = 12.2 + Math.sin(clock.elapsedTime * 1.8) * 0.35;
    }
    if (ringRef.current) {
      const s = 1 + Math.sin(clock.elapsedTime * 3.0) * 0.08;
      ringRef.current.scale.set(s, s, 1);
    }
  });

  const hubStatus =
    stage === "CRASH_TEST"
      ? citizenReports.length > 0
        ? "RECEIVING SOS"
        : "MONITORING"
      : stage === "INVESTIGATING"
      ? "DELIBERATING"
      : stage === "HUMAN_GATE"
      ? "AWAITING MAYOR"
      : showingExtreme
      ? "RESIDUAL CHECK"
      : "VERIFIED";

  const hubColor =
    stage === "COUNTERFACTUAL" && !showingExtreme
      ? "#2a9d8f"
      : stage === "INVESTIGATING" || stage === "HUMAN_GATE"
      ? "#d89b52"
      : citizenReports.length > 0
      ? "#f87171"
      : "#2a9d8f";

  const showSos = (stage === "INVESTIGATING" || stage === "HUMAN_GATE") && citizenReports.length > 0 && stormMinute >= 10;
  const showWorkOrderArcs = stage === "COUNTERFACTUAL" && !showingExtreme && workOrderTargets.length > 0;
  const showConfirmations = stage === "COUNTERFACTUAL" && !showingExtreme && citizenConfirmations.length > 0;

  return (
    <group name="CivicNervousSystem">
      {/* PARENT MUNICIPAL COMMAND HUB anchored directly above COMM_001 */}
      <group position={[parentHub.x, 0, parentHub.z]}>
        <mesh position={[0, 8.2, 0]}>
          <cylinderGeometry args={[0.16, 0.24, 5.2, 8]} />
          <meshBasicMaterial color={hubColor} transparent opacity={0.45} />
        </mesh>
        <mesh ref={haloRef} position={[0, 12.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[4.4, 0.28, 10, 6]} />
          <meshStandardMaterial color={hubColor} emissive={hubColor} emissiveIntensity={0.65} roughness={0.3} />
        </mesh>
        <mesh ref={ringRef} position={[0, 12.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[5.2, 5.7, 36]} />
          <meshBasicMaterial color="#eae5da" transparent opacity={0.32} side={THREE.DoubleSide} />
        </mesh>
        <Html position={[0, 15.8, 0]} center distanceFactor={96} zIndexRange={[22, 32]} style={{ pointerEvents: "auto" }}>
          <button
            onClick={stage === "CRASH_TEST" ? onDispatchToMunicipality : undefined}
            className="whitespace-nowrap rounded-full border border-white/20 bg-[#0e1218]/90 px-2.5 py-0.5 font-mono text-[8.5px] font-bold text-[#eae5da] shadow-xl backdrop-blur-md transition hover:border-[#d89b52]"
          >
            <span
              className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: hubColor }}
            />
            PARENT AI · {hubStatus}
          </button>
        </Html>
      </group>

      {/* DEMO SCENE 3: Focused live SOS arc from the selected endangered citizen -> Parent AI Hub */}
      {forceSosArc && (
        <SignalArc
          from={[forceSosArc.x, 3.0, forceSosArc.z]}
          to={[parentHub.x, 12.2, parentHub.z]}
          color="#ef4444"
          apexY={26}
          speed={0.55}
          phaseOffset={0}
        />
      )}

      {/* BEAT 1 & 2: CHILD AGENT RED SOS POP-UPS + CURVED SOS ARCS -> PARENT HUB */}
      {showSos &&
        citizenReports.slice(0, 4).map((rpt, i) => {
          const isCrit = rpt.severity === "CRITICAL";
          const cardColor = isCrit ? "#c0392b" : "#d89b52";
          const yLift = 11.8 + (i % 2) * 5.2;
          const xStagger = i === 0 ? -4.5 : i === 1 ? 5.5 : (i % 2 === 0 ? -3.0 : 3.0);
          return (
            <group key={rpt.report_id}>
              {/* Pulsing vertical leader & radar ring */}
              <group position={[rpt.x, 0.25, rpt.z]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[2.1, 2.65, 32]} />
                  <meshBasicMaterial color={cardColor} transparent opacity={0.85} side={THREE.DoubleSide} />
                </mesh>
                <mesh position={[0, yLift / 2, 0]}>
                  <cylinderGeometry args={[0.09, 0.09, yLift, 6]} />
                  <meshBasicMaterial color={cardColor} transparent opacity={0.65} />
                </mesh>
                <Html position={[xStagger, yLift + 1.1, 0]} center distanceFactor={42} zIndexRange={[10, 20]} style={{ pointerEvents: "auto" }}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onFocusCoords(rpt.x, rpt.z, rpt.resident_id);
                    }}
                    className="whitespace-nowrap rounded border bg-[#111317]/95 px-2 py-1 text-left font-mono shadow-2xl transition hover:scale-105"
                    style={{ borderColor: cardColor, borderLeftWidth: 3 }}
                  >
                    <div className="text-[8.5px] font-bold text-[#eae5da]">
                      <span style={{ color: cardColor }}>[!]</span> {rpt.resident_name.toUpperCase()} ({rpt.age})
                    </div>
                    <div className="text-[7.5px] font-semibold" style={{ color: isCrit ? "#fca5a5" : "#f0be7d" }}>
                      {rpt.issue_tag}
                    </div>
                    <div className="text-[7px] text-[#eae5da]/55">
                      ✓ {rpt.event_id} RECEIVED
                    </div>
                  </button>
                </Html>
              </group>

              {/* Animated curved signal arc: Child Agent -> Parent Municipal Command Hub */}
              <SignalArc
                from={[rpt.x, 3.0, rpt.z]}
                to={[parentHub.x, 12.2, parentHub.z]}
                color="#d89b52"
                apexY={23 + (i % 3) * 3.5}
                speed={stage === "INVESTIGATING" ? 0.65 : 0.34}
                phaseOffset={i * 0.24}
                dashed={false}
              />
            </group>
          );
        })}

      {/* BEAT 5A: TEAL WORK-ORDER DISPATCH ARCS (PARENT HUB -> DRAIN / ROAD / CLINIC) */}
      {showWorkOrderArcs &&
        workOrderTargets.map((wo, i) => (
          <SignalArc
            key={wo.id}
            from={[parentHub.x, 12.2, parentHub.z]}
            to={[wo.x, 2.2, wo.z]}
            color="#2a9d8f"
            apexY={25 + i * 2.5}
            speed={0.45}
            phaseOffset={i * 0.3}
          />
        ))}

      {/* BEAT 5B: GREEN / AMBER CITIZEN CONFIRMATION POP-UPS (CHILD -> PARENT) */}
      {showConfirmations &&
        citizenConfirmations.slice(0, 3).map((cf, i) => {
          const ok = cf.status === "CONFIRMED";
          const col = ok ? "#2a9d8f" : "#d89b52";
          const yLift = 7.4 + i * 3.6;
          return (
            <group key={cf.resident_id}>
              <group position={[cf.x, 0.25, cf.z]}>
                <mesh position={[0, yLift / 2, 0]}>
                  <cylinderGeometry args={[0.07, 0.07, yLift, 6]} />
                  <meshBasicMaterial color={col} transparent opacity={0.5} />
                </mesh>
                <Html position={[0, yLift + 0.8, 0]} center distanceFactor={76} zIndexRange={[16, 26]} style={{ pointerEvents: "none" }}>
                  <div
                    className="whitespace-nowrap rounded border bg-[#111317]/95 px-2 py-1 font-mono shadow-xl"
                    style={{ borderColor: col, borderLeftWidth: 3 }}
                  >
                    <div className="text-[8.5px] font-bold" style={{ color: ok ? "#5eead4" : "#f0be7d" }}>
                      {ok ? "✓ CLEAR" : "⚠ STILL AFFECTED"} · {cf.resident_name.split(" ")[0].toUpperCase()}
                    </div>
                    <div className="text-[7.5px] text-[#eae5da]/80">
                      {ok ? (cf.saved_min > 0.1 ? `Route restored · saved ${cf.saved_min.toFixed(1)} min` : "Direct route restored") : "Residual delay active"}
                    </div>
                  </div>
                </Html>
              </group>
              {ok && (
                <SignalArc
                  from={[cf.x, 2.8, cf.z]}
                  to={[parentHub.x, 12.2, parentHub.z]}
                  color="#5eead4"
                  apexY={20 + i * 2}
                  speed={0.28}
                  phaseOffset={i * 0.35}
                  dashed
                />
              )}
            </group>
          );
        })}
    </group>
  );
};
