export const defaultPhysicsConfig: PhysicsConfig = {
  // World gravity
  gravityY: -1.5,

  // Container
  containerWidth: 8,
  containerHeight: 4,
  containerDepth: 0.7,
  containerWallThickness: 0.1,
  containerFriction: 1,
  containerRestitution: 0.5,

  // Cube
  cubesCount: 5,
  cubeSize: 0.5,
  explosionStrength: 10,
  cubeLinearDamping: .9,
  cubeAngularDamping: .9,
  cubeMass: 1,
  cubeFriction: 0,
  cubeRestitution: 0,

  // Buoyancy rotation
  rotationBaseFactor: 0.5,
  rotationSmoothing: 0.1,
  rotationMinSpeed: 0.01,
};

export interface PhysicsConfig {
  // World gravity
  gravityY: number;

  // Container
  containerWidth: number;
  containerHeight: number;
  containerDepth: number;
  containerWallThickness: number;
  containerFriction: number;
  containerRestitution: number;

  // Cube
  cubesCount: number;
  cubeSize: number;
  explosionStrength: number;
  cubeLinearDamping: number;
  cubeAngularDamping: number;
  cubeMass: number;
  cubeFriction: number;
  cubeRestitution: number;

  // Buoyancy rotation
  rotationBaseFactor: number;
  rotationSmoothing: number;
  rotationMinSpeed: number;
}