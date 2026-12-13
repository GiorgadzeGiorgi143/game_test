export type GameState = 'perched' | 'flying' | 'gameover';

export type CameraMode = 'diorama' | 'chase';

export interface FloatingPopup {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  opacity: number;
}

export interface HudSnapshot {
  state: GameState;
  altitudeMeters: number;
  score: number;
  multiplier: number;
  bestAltitude: number;
  layerName: string;
  layerColor: string;
  berriesCollected: number;
  berryStreak: number;
  hasShield: boolean;
  cameraMode: CameraMode;
  gameoverReason: string;
  isNewBest: boolean;
  milestoneBanner: string | null;
}

export const PALETTE = {
  skyBottom: '#FDF9F1',
  skyMid: '#EAF3F5',
  skyHigh: '#CFE5EC',
  skyUpper: '#9AC5D4',
  skyStratosphere: '#2C5069',
  ink: '#3D2B1F',
  bark: '#6E4B32',
  barkDark: '#523622',
  leaf: '#36693C',
  leafLight: '#5A8F5E',
  birdBody: '#7B1318',
  birdWing: '#9B2C2C',
  birdBelly: '#FFDAD7',
  beak: '#E09F3E',
  cloudFill: '#FFFFFF',
  cloudShade: '#E6E2DA',
  stormFill: '#484741',
  stormShade: '#31302B',
  gold: '#E09F3E',
  updraft: '#5A8F5E',
  teal: '#004548',
} as const;
