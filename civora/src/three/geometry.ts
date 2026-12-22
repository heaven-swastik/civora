import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
export const softGeometry = new RoundedBoxGeometry(1, 1, 1, 3, 0.18);
