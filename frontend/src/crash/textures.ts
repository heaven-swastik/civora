import * as THREE from "three";

export interface PBRSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export interface ArchTextures {
  asphalt: PBRSet;
  concrete: PBRSet;
  brick: PBRSet;
  plaster: PBRSet;
  grass: PBRSet;
}

let cached: ArchTextures | null = null;

function loadSet(loader: THREE.TextureLoader, name: string, rx: number, ry: number): PBRSet {
  const prep = (url: string, isColor: boolean) => {
    const tex = loader.load(url);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = 4;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  return {
    map: prep(`/textures/${name}_diff.jpg`, true),
    normalMap: prep(`/textures/${name}_nor.jpg`, false),
    roughnessMap: prep(`/textures/${name}_rough.jpg`, false),
  };
}

export function getArchTextures(): ArchTextures {
  if (cached) return cached;
  const loader = new THREE.TextureLoader();
  cached = {
    asphalt: loadSet(loader, "asphalt", 12, 2),
    concrete: loadSet(loader, "concrete", 10, 10),
    brick: loadSet(loader, "brick", 2.5, 2.0),
    plaster: loadSet(loader, "plaster", 2.0, 2.0),
    grass: loadSet(loader, "grass", 14, 12),
  };
  return cached;
}
