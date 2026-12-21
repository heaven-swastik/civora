import type { TimeSlot, WeatherMode } from "../types/contract";

export interface WorldPlace {
  id: string;
  label: string;
  sublabel?: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: string;
  roofColor: string;
  kind: "home" | "school" | "clinic" | "hospital" | "market" | "park";
}

export interface StoryResident {
  id: string;
  name: string;
  role: string;
  age: number;
  household: string;
  homeId: string;
  shirt: string;
  skin: string;
  hair: string;
  scale: number;
  prop: "backpack" | "briefcase" | "cane" | "shawl" | "coat" | "apron" | "bag" | "none";
  speed: number;
  isVulnerable: boolean;
  relation: string;
  schedule: Record<TimeSlot, { placeId: string; activity: string; alert?: string }>;
}

// ── 9 Crisp Labeled 3D Voxel Places in Our Behala Block ─────────────────────
export const WORLD_PLACES: WorldPlace[] = [
  { id: "roy_home", label: "Roy Home", sublabel: "HH_01 • Multi-Gen", x: -14, z: -9, w: 4.4, d: 3.8, h: 3.2, color: "#fef3c7", roofColor: "#b45309", kind: "home" },
  { id: "das_home", label: "Das Home", sublabel: "HH_02 • Maternal", x: -14, z: 7, w: 4.2, d: 3.6, h: 2.9, color: "#fde68a", roofColor: "#c2410c", kind: "home" },
  { id: "sen_home", label: "Sen Home", sublabel: "HH_03 • Family", x: -4, z: -9, w: 4.2, d: 3.6, h: 3.1, color: "#e0e7ff", roofColor: "#4338ca", kind: "home" },
  { id: "ghosh_home", label: "Ghosh Home", sublabel: "HH_04 • Local Care", x: -4, z: 7, w: 4.0, d: 3.5, h: 2.8, color: "#dcfce7", roofColor: "#15803d", kind: "home" },

  { id: "school", label: "National Gems School", sublabel: "Open 07:30–16:00", x: 6, z: -9.5, w: 6.4, d: 4.2, h: 3.8, color: "#fed7aa", roofColor: "#9a3412", kind: "school" },
  { id: "market", label: "Behala Market", sublabel: "Busy 07:00–21:00", x: 6, z: 8, w: 6.0, d: 4.0, h: 2.6, color: "#f1f5f9", roofColor: "#0f766e", kind: "market" },
  { id: "park", label: "Behala Park & Pond", sublabel: "Green Space", x: -9, z: 0, w: 5.2, d: 4.4, h: 0.4, color: "#22c55e", roofColor: "#16a34a", kind: "park" },

  { id: "chabi_clinic", label: "Chabi Medical (UPHC)", sublabel: "Daytime: 10:30–17:30", x: 14.5, z: -7.5, w: 4.8, d: 3.8, h: 3.3, color: "#e0f2fe", roofColor: "#0284c7", kind: "clinic" },
  { id: "vidyasagar", label: "Vidyasagar Hospital", sublabel: "24×7 Emergency", x: 15.0, z: 7.5, w: 6.0, d: 4.8, h: 5.6, color: "#f8fafc", roofColor: "#0f766e", kind: "hospital" },
];

export const PLACE_MAP: Record<string, WorldPlace> = Object.fromEntries(WORLD_PLACES.map((p) => [p.id, p]));

// ── 12 Named Living Residents (4 Coupled Behala Households) ─────────────────
export const STORY_RESIDENTS: StoryResident[] = [
  // Household 1: Roy Family (Multigenerational)
  {
    id: "priya", name: "Priya Roy", role: "Working Parent", age: 36, household: "Roy Family", homeId: "roy_home",
    shirt: "#0f766e", skin: "#e2b08d", hair: "#1e1b18", scale: 1.0, prop: "briefcase", speed: 2.6, isVulnerable: false,
    relation: "Mom of Aarav • Caregiver of Bimal",
    schedule: {
      morning_rush: { placeId: "school", activity: "Dropping Aarav at school → work" },
      midday: { placeId: "market", activity: "Office lunch & quick errands" },
      evening_peak: { placeId: "school", activity: "Rushing to pick up Aarav", alert: "Traffic delay — Aarav waiting!" },
      night: { placeId: "roy_home", activity: "Caring for Bimal at home" },
    },
  },
  {
    id: "aarav", name: "Aarav Roy", role: "Child Student", age: 8, household: "Roy Family", homeId: "roy_home",
    shirt: "#ec4899", skin: "#e8bb99", hair: "#1f1c18", scale: 0.72, prop: "backpack", speed: 1.9, isVulnerable: true,
    relation: "Son of Priya (needs escort!)",
    schedule: {
      morning_rush: { placeId: "school", activity: "Walking to class with Mom" },
      midday: { placeId: "school", activity: "Studying in Class 3" },
      evening_peak: { placeId: "school", activity: "Waiting at gate for Mom", alert: "⚠ Mom delayed in lane jam!" },
      night: { placeId: "roy_home", activity: "Homework & sleep at home" },
    },
  },
  {
    id: "bimal", name: "Bimal Roy", role: "Elderly Chronic-Care", age: 72, household: "Roy Family", homeId: "roy_home",
    shirt: "#dc2626", skin: "#d9a986", hair: "#d1d5db", scale: 0.94, prop: "cane", speed: 1.15, isVulnerable: true,
    relation: "Grandfather • BP patient (slow walk)",
    schedule: {
      morning_rush: { placeId: "park", activity: "Slow morning walk in park" },
      midday: { placeId: "chabi_clinic", activity: "BP medicine refill at Chabi" },
      evening_peak: { placeId: "chabi_clinic", activity: "Needs evening checkup", alert: "⚠ Chabi closing soon!" },
      night: { placeId: "vidyasagar", activity: "Chest pain — needs 24×7 care", alert: "✖ Chabi CLOSED! Long walk to Vidyasagar!" },
    },
  },

  // Household 2: Das Family (Maternal)
  {
    id: "ananya", name: "Ananya Das", role: "Maternal Care", age: 29, household: "Das Family", homeId: "das_home",
    shirt: "#d97706", skin: "#e6b794", hair: "#171412", scale: 0.96, prop: "shawl", speed: 1.45, isVulnerable: true,
    relation: "Expecting mom • Escorted by Rohan",
    schedule: {
      morning_rush: { placeId: "chabi_clinic", activity: "Prenatal checkup at Chabi" },
      midday: { placeId: "das_home", activity: "Resting at home" },
      evening_peak: { placeId: "park", activity: "Gentle evening walk" },
      night: { placeId: "vidyasagar", activity: "Urgent checkup needed", alert: "✖ Waiting for escort • Chabi CLOSED!" },
    },
  },
  {
    id: "rohan", name: "Rohan Das", role: "Daily-Wage Commuter", age: 31, household: "Das Family", homeId: "das_home",
    shirt: "#0284c7", skin: "#d49b76", hair: "#181512", scale: 1.03, prop: "bag", speed: 2.9, isVulnerable: false,
    relation: "Husband & escort for Ananya",
    schedule: {
      morning_rush: { placeId: "market", activity: "Loading morning delivery work" },
      midday: { placeId: "market", activity: "Daily-wage shift at Behala Market" },
      evening_peak: { placeId: "das_home", activity: "Hurrying home in traffic", alert: "⚠ Lost wage if stuck >20m!" },
      night: { placeId: "vidyasagar", activity: "Escorting Ananya to Hospital" },
    },
  },

  // Household 3: Sen Family
  {
    id: "meera", name: "Meera Sen", role: "Working Parent", age: 38, household: "Sen Family", homeId: "sen_home",
    shirt: "#0d9488", skin: "#e1ae8b", hair: "#272320", scale: 0.99, prop: "briefcase", speed: 2.5, isVulnerable: false,
    relation: "Mom of Diya & Arjun",
    schedule: {
      morning_rush: { placeId: "school", activity: "School drop with Diya" },
      midday: { placeId: "chabi_clinic", activity: "Quick clinic prescription stop" },
      evening_peak: { placeId: "market", activity: "Buying dinner vegetables" },
      night: { placeId: "sen_home", activity: "Dinner with family" },
    },
  },
  {
    id: "diya", name: "Diya Sen", role: "Child Student", age: 10, household: "Sen Family", homeId: "sen_home",
    shirt: "#f472b6", skin: "#eabfa0", hair: "#1d1815", scale: 0.76, prop: "backpack", speed: 2.0, isVulnerable: true,
    relation: "Daughter of Meera",
    schedule: {
      morning_rush: { placeId: "school", activity: "Morning assembly walk" },
      midday: { placeId: "school", activity: "Math & science class" },
      evening_peak: { placeId: "park", activity: "Playing after school" },
      night: { placeId: "sen_home", activity: "Sleeping at home" },
    },
  },
  {
    id: "arjun", name: "Arjun Sen", role: "Youth / Gig Worker", age: 21, household: "Sen Family", homeId: "sen_home",
    shirt: "#7c3aed", skin: "#dba681", hair: "#181512", scale: 1.02, prop: "bag", speed: 3.1, isVulnerable: false,
    relation: "Elder brother • Delivery rider",
    schedule: {
      morning_rush: { placeId: "market", activity: "First grocery delivery run" },
      midday: { placeId: "vidyasagar", activity: "Medicine courier to hospital" },
      evening_peak: { placeId: "market", activity: "Peak dinner order rush" },
      night: { placeId: "market", activity: "Late-night delivery shift" },
    },
  },

  // Household 4: Ghosh Household (Care & Services)
  {
    id: "ghosh_doc", name: "Dr. Ghosh", role: "UPHC Doctor", age: 44, household: "Ghosh Home", homeId: "ghosh_home",
    shirt: "#f8fafc", skin: "#dfae8b", hair: "#374151", scale: 1.03, prop: "coat", speed: 2.3, isVulnerable: false,
    relation: "Runs Chabi Medical (day shift)",
    schedule: {
      morning_rush: { placeId: "chabi_clinic", activity: "Opening morning OPD" },
      midday: { placeId: "chabi_clinic", activity: "Seeing patients (queue building!)" },
      evening_peak: { placeId: "chabi_clinic", activity: "Closing OPD at 17:30", alert: "No night staff funded!" },
      night: { placeId: "ghosh_home", activity: "Off duty — clinic locked" },
    },
  },
  {
    id: "tapan", name: "Tapan Ghosh", role: "Shopkeeper", age: 51, household: "Ghosh Home", homeId: "ghosh_home",
    shirt: "#15803d", skin: "#d69e77", hair: "#4b5563", scale: 1.0, prop: "apron", speed: 2.1, isVulnerable: false,
    relation: "Vegetable vendor at Behala Market",
    schedule: {
      morning_rush: { placeId: "market", activity: "Setting up market stall" },
      midday: { placeId: "market", activity: "Serving local shoppers" },
      evening_peak: { placeId: "market", activity: "Peak evening sales" },
      night: { placeId: "ghosh_home", activity: "Closing shop for the night" },
    },
  },
  {
    id: "kamala", name: "Kamala Devi", role: "Elderly Solo", age: 76, household: "Ghosh Home", homeId: "ghosh_home",
    shirt: "#9f1239", skin: "#d5a37e", hair: "#e5e7eb", scale: 0.90, prop: "cane", speed: 1.05, isVulnerable: true,
    relation: "Lives alone • Needs walkable clinic",
    schedule: {
      morning_rush: { placeId: "market", activity: "Slow walk for milk" },
      midday: { placeId: "chabi_clinic", activity: "Routine sugar check" },
      evening_peak: { placeId: "park", activity: "Resting on park bench" },
      night: { placeId: "vidyasagar", activity: "Dizzy — nobody to escort!", alert: "✖ Solo elder stuck at night!" },
    },
  },
  {
    id: "vikram", name: "Vikram Das", role: "Ambulance Driver", age: 34, household: "Das Family", homeId: "das_home",
    shirt: "#1d4ed8", skin: "#cf9671", hair: "#111827", scale: 1.04, prop: "none", speed: 2.8, isVulnerable: false,
    relation: "Emergency response driver",
    schedule: {
      morning_rush: { placeId: "vidyasagar", activity: "Ambulance standby at hospital" },
      midday: { placeId: "vidyasagar", activity: "Checking oxygen & route" },
      evening_peak: { placeId: "school", activity: "Navigating narrow lane", alert: "⚠ Narrow lane jammed!" },
      night: { placeId: "vidyasagar", activity: "High night call volume!" },
    },
  },
];

export function computeTarget(
  res: StoryResident,
  timeSlot: TimeSlot,
  weatherMode: WeatherMode,
  clinic24x7Fixed: boolean
): { x: number; z: number; activity: string; placeName: string; alert: string | null } {
  let slot = res.schedule[timeSlot];
  let targetId = slot.placeId;
  let activity = slot.activity;
  let alert: string | null = slot.alert || null;

  // LIVE FIX EFFECT: Once human approves 24x7 upgrade on Chabi Medical, night residents go straight there!
  if (clinic24x7Fixed && (timeSlot === "night" || timeSlot === "evening_peak")) {
    if (res.id === "bimal" || res.id === "ananya" || res.id === "kamala") {
      targetId = "chabi_clinic";
      activity = "Safe nearby 24×7 care at Chabi!";
      alert = null;
    }
    if (res.id === "ghosh_doc") {
      targetId = "chabi_clinic";
      activity = "24×7 night-shift doctor ON DUTY!";
      alert = null;
    }
  }

  // Weather alerts
  if (weatherMode === "monsoon_rain" && res.isVulnerable && !alert && targetId !== res.homeId) {
    alert = "🌧 Flooded lane — walking slower!";
  }
  if (weatherMode === "heatwave" && res.isVulnerable && timeSlot === "midday" && targetId !== res.homeId) {
    alert = "🔥 Extreme heat — risky walk!";
  }

  const place = PLACE_MAP[targetId] || PLACE_MAP[res.homeId];
  // Deterministic spread around building entrance so clustered residents remain readable
  const slotIdx = STORY_RESIDENTS.findIndex((r) => r.id === res.id);
  const spread = slotIdx >= 0 ? slotIdx : 0;
  const col = (spread % 5) - 2;
  const row = Math.floor(spread / 5) % 2;
  const ox = col * 1.35;
  const oz = place.d / 2 + 1.15 + row * 1.2;
  return {
    x: place.x + ox,
    z: place.z > 0 ? place.z - oz : place.z + oz,
    activity,
    placeName: place.label,
    alert,
  };
}
