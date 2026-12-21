import React from "react";
import type { MPResident } from "./types";

/** Distinct vector avatar ("pic/shape") mirroring each agent's 3D silhouette, color, and role props. */
export const AgentAvatarSvg: React.FC<{ r: MPResident; size?: number }> = ({ r, size = 44 }) => {
  const isChild = r.mobility === "child_assisted";
  const isSenior = r.mobility === "slow_cane" || r.mobility === "wheelchair_or_slow" || r.mobility === "standard_senior";
  const isMaternal = r.mobility === "maternal_priority";
  const isMedic = r.id === "R-008" || r.id === "R-012";
  const isAmb = r.mode === "ambulance";
  const isMerchant = r.id === "R-011" || r.id === "R-013";

  if (isAmb) {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0">
        <rect x="4" y="4" width="56" height="56" rx="14" fill="#1b2230" stroke="#ef4444" strokeWidth="2" />
        <rect x="26" y="16" width="10" height="5" rx="2" fill="#ef4444" />
        <rect x="11" y="21" width="42" height="23" rx="4" fill="#f5f3ee" />
        <rect x="11" y="31" width="42" height="5" fill="#c0392b" />
        <rect x="38" y="25" width="12" height="9" rx="2" fill="#1f2937" />
        <path d="M21 25h5v9h-5zM19 27h9v5h-9z" fill="#c0392b" />
        <circle cx="20" cy="45" r="5" fill="#111317" stroke="#94a3b8" strokeWidth="2" />
        <circle cx="44" cy="45" r="5" fill="#111317" stroke="#94a3b8" strokeWidth="2" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0">
      <rect x="4" y="4" width="56" height="56" rx="14" fill="#161b24" stroke={r.color} strokeOpacity="0.65" strokeWidth="2" />
      {/* Yellow backpack behind student */}
      {isChild && <rect x="14" y="30" width="11" height="17" rx="3" fill="#f59e0b" />}
      {/* Messenger bag for commuters */}
      {!isChild && !isSenior && !isMedic && !isMaternal && !isMerchant && (
        <rect x="40" y="34" width="8" height="13" rx="2" fill="#264653" stroke="#94a3b8" strokeWidth="0.8" />
      )}
      {/* Coat / Lower Silhouette */}
      {isMaternal ? (
        <path d="M20 52 L24 31 H40 L44 52 Z" fill={r.coat} />
      ) : (
        <rect x="22" y="31" width="20" height="21" rx="6" fill={isMedic ? "#f8fafc" : r.coat} />
      )}
      {/* Shirt / Torso Accent */}
      <rect x="24" y="30" width="16" height="13" rx="5" fill={isMedic ? "#e2e8f0" : r.color} />
      {/* Maternal golden sash */}
      {isMaternal && <path d="M22 33 L42 43" stroke="#f0be7d" strokeWidth="3.2" strokeLinecap="round" />}
      {/* Medic Cross */}
      {isMedic && (
        <g>
          <rect x="28" y="36" width="8" height="2.6" fill={r.id === "R-008" ? "#c0392b" : "#2a9d8f"} />
          <rect x="30.7" y="33.3" width="2.6" height="8" fill={r.id === "R-008" ? "#c0392b" : "#2a9d8f"} />
        </g>
      )}
      {/* Senior Cane */}
      {isSenior && <line x1="45" y1="36" x2="49" y2="53" stroke="#a07855" strokeWidth="2.6" strokeLinecap="round" />}
      {/* Head */}
      <circle cx="32" cy="21" r={isChild ? 9.5 : 8.5} fill="#d8ad8a" />
      {/* Hair / Cap / Brim Hat */}
      <path
        d="M23 20 C23 11, 41 11, 41 20 Z"
        fill={isSenior ? "#d6dbe0" : isChild ? "#f59e0b" : "#1f1c19"}
      />
      {isMerchant && <rect x="17" y="16" width="30" height="3.2" rx="1.6" fill="#8c6239" />}
      {isChild && <rect x="31" y="17" width="12" height="3" rx="1.5" fill="#d97706" />}
    </svg>
  );
};
