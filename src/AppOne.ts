import {
  Engine,
  Scene,
  ArcRotateCamera,
  Vector3,
  HemisphericLight,
  MeshBuilder,
  StandardMaterial,
  Color3,
  KeyboardEventTypes,
  Mesh,
} from "@babylonjs/core";
import { AxesViewer } from "@babylonjs/core/Debug/axesViewer";

import {
  PhysicsAggregate,
  PhysicsShapeType,
  HavokPlugin,
  PhysicsBody,
  PhysicsMotionType,
  PhysicsShape,
} from "@babylonjs/core/Physics/v2";

import { PhysicsViewer } from "@babylonjs/core/Debug/physicsViewer";
import HavokPhysics from "@babylonjs/havok";
import GUI from "lil-gui";
import { PhysicsConfig, defaultPhysicsConfig } from "./config/PhysicsConfig";

export class AppOne {
  readonly engine: Engine;
  readonly canvas: HTMLCanvasElement;
  readonly scene: Scene;

  private physicsPlugin!: HavokPlugin;
  private innerCubes: Mesh[] = [];
  private cubeAggs: PhysicsAggregate[] = [];
  private cubeShapes: PhysicsShape[] = [];
  private physicsViewer!: PhysicsViewer;
  private readonly config: PhysicsConfig;

  private gui?: GUI;
  private staticBodies: PhysicsBody[] = [];

  private constructor(
    canvas: HTMLCanvasElement,
    config: PhysicsConfig = defaultPhysicsConfig
  ) {
    this.canvas = canvas;
    this.engine = new Engine(canvas);
    this.scene  = new Scene(this.engine);
    this.config = config;

    this.registerResizeHandler();
  }

  static async create(
    canvas: HTMLCanvasElement,
    config: PhysicsConfig = defaultPhysicsConfig
  ): Promise<AppOne> {
    const app = new AppOne(canvas, config);
    await app.init();
    return app;
  }

  run(): void {
    this.engine.runRenderLoop(() => this.scene.render());
  }

  debug(enable: boolean = true): void {
    if (enable) {
      this.initDebugGui();
    } else {
      this.destroyDebugGui();
    }
  }

  // ──────────────────────────────────────────
  // Inicialización interna
  // ──────────────────────────────────────────

  private async init(): Promise<void> {
    await this.initPhysics();
    this.setupCamera();
    this.setupLighting();
    this.buildWorld();
    this.registerExplosionInput();
    this.setupPhysicsViewer();
    this.registerBuoyancyRotationEffect();

    new AxesViewer(this.scene, 2); // 2 = longitud de los ejes
  }

  private registerResizeHandler(): void {
    window.addEventListener("resize", () => this.engine.resize());
  }

  private async initPhysics(): Promise<void> {
    const havokInstance = await HavokPhysics({
      locateFile: (file: string) =>
        file.endsWith(".wasm") ? "/HavokPhysics.wasm" : file,
    });

    this.physicsPlugin = new HavokPlugin(true, havokInstance);

    const gravity = new Vector3(0, this.config.gravityY, 0);
    this.scene.enablePhysics(gravity, this.physicsPlugin);

    const physicsEngine = this.scene.getPhysicsEngine();
    if (physicsEngine) {
      // 🔹 Paso de física más fino que el default 1/60
      physicsEngine.setTimeStep(1 / 60);      // por ejemplo, 120 Hz

      // 🔹 Y si quieres aún más precisión, añade substeps
      // (Babylon expone setSubTimeStep en el engine de físicas) :contentReference[oaicite:1]{index=1}
      //physicsEngine.setSubTimeStep(1 / 240);   // subpasos todavía más pequeños
    }
  }

  private setupCamera(): void {
    // Rotamos 180º el alpha para mirar desde el “otro lado”
    const alpha = Math.PI / 4 + Math.PI; // antes: Math.PI / 4
    const beta  = Math.PI / 3;
    const radius = 12;
    const target = Vector3.Zero();

    const camera = new ArcRotateCamera(
      "camera1",
      alpha,
      beta,
      radius,
      target,
      this.scene
    );
    camera.attachControl(this.canvas, true);
  }

  private setupLighting(): void {
    new HemisphericLight("light", new Vector3(0, 1, 0), this.scene);
  }

  private buildWorld(): void {
    const {
      containerWidth,
      containerHeight,
      containerDepth,
      containerWallThickness,
      cubeSize,
      cubeMass,
      cubeFriction,
      cubeRestitution,
      cubeLinearDamping,
      cubeAngularDamping,
    } = this.config;

    const halfW = containerWidth  / 2;
    const halfH = containerHeight / 2;
    const halfD = containerDepth  / 2;

    this.staticBodies = [];

    // Asegurarnos de tener physicsViewer ANTES de llamarle a showBody
    if (!this.physicsViewer) {
      this.physicsViewer = new PhysicsViewer(this.scene);
    }

    // Suelo
    const floor = MeshBuilder.CreateBox("floor", {
      width:  containerWidth,
      height: containerWallThickness,
      depth:  containerDepth,
    }, this.scene);
    const floorBody = this.createStaticBox(
      floor,
      new Vector3(0, -halfH, 0),
      new Vector3(containerWidth, containerWallThickness, containerDepth)
    );

    // Techo
    const ceiling = MeshBuilder.CreateBox("ceiling", {
      width:  containerWidth,
      height: containerWallThickness,
      depth:  containerDepth,
    }, this.scene);
    const ceilingBody = this.createStaticBox(
      ceiling,
      new Vector3(0, halfH, 0),
      new Vector3(containerWidth, containerWallThickness, containerDepth)
    );
    if (ceilingBody.shape) {
      ceilingBody.shape.material = {
        friction: 1,
        restitution: 0,
      };
    }

    // Pared izquierda (–X)
    const leftWall = MeshBuilder.CreateBox("leftWall", {
      width:  containerWallThickness,
      height: containerHeight,
      depth:  containerDepth,
    }, this.scene);
    const leftBody = this.createStaticBox(
      leftWall,
      new Vector3(-halfW, 0, 0),
      new Vector3(containerWallThickness, containerHeight, containerDepth)
    );

    // Pared derecha (+X)
    const rightWall = MeshBuilder.CreateBox("rightWall", {
      width:  containerWallThickness,
      height: containerHeight,
      depth:  containerDepth,
    }, this.scene);
    const rightBody = this.createStaticBox(
      rightWall,
      new Vector3(halfW, 0, 0),
      new Vector3(containerWallThickness, containerHeight, containerDepth)
    );

    // ⚠️ Intercambiamos front / back en Z:
    // BACK en +Z, FRONT en –Z (front sigue siendo el oculto)

    // Pared trasera ahora en +Z (BACK, visible)
    const backWall = MeshBuilder.CreateBox("backWall", {
      width:  containerWidth,
      height: containerHeight,
      depth:  containerWallThickness,
    }, this.scene);
    const backBody = this.createStaticBox(
      backWall,
      new Vector3(0, 0, halfD),
      new Vector3(containerWidth, containerHeight, containerWallThickness)
    );

    // Pared frontal ahora en –Z (FRONT, oculta)
    const frontWall = MeshBuilder.CreateBox("frontWall", {
      width:  containerWidth,
      height: containerHeight,
      depth:  containerWallThickness,
    }, this.scene);
    frontWall.isVisible = false;
    const frontBody = this.createStaticBox(
      frontWall,
      new Vector3(0, 0, -halfD),
      new Vector3(containerWidth, containerHeight, containerWallThickness)
    );

    // Cubos interiores
    // Anillos interiores (antes cubos interiores)
    this.innerCubes  = [];
    this.cubeAggs    = [];
    this.cubeShapes  = [];

    for (let i = 0; i < this.config.cubesCount; i++) {
      const ring = MeshBuilder.CreateTorus(
        `innerRing_${i}`,
        {
          diameter:   cubeSize,         // diámetro del anillo
          thickness:  cubeSize * 0.3,   // grosor del “tubo”
          tessellation: 8,
        },
        this.scene
      );

      const offsetX = (i - (this.config.cubesCount - 1) / 2) * (cubeSize * 1.5);

      ring.position = new Vector3(
        offsetX,
        -halfH + cubeSize / 2 + 0.01,
        0
      );

      const ringMat = new StandardMaterial(`ringMat_${i}`, this.scene);
      ringMat.diffuseColor = new Color3(0.1, 0.8, 1.0);
      ring.material = ringMat;

      // 🔴 IMPORTANTE: usar MESH para que el collider respete el hueco
      const agg = new PhysicsAggregate(
        ring,
        PhysicsShapeType.MESH,
        {
          mass:        cubeMass,
          restitution: cubeRestitution,
          friction:    cubeFriction,
        },
        this.scene
      );

      const shape = agg.shape as PhysicsShape;

      agg.body.setLinearDamping(cubeLinearDamping);
      agg.body.setAngularDamping(cubeAngularDamping);

      this.innerCubes.push(ring);
      this.cubeAggs.push(agg);
      this.cubeShapes.push(shape);

      this.physicsViewer.showBody(agg.body);
    }

    this.addCentralObstacle();

    // Mostrar también los cuerpos estáticos en el viewer
    this.physicsViewer.showBody(floorBody);
    this.physicsViewer.showBody(ceilingBody);
    this.physicsViewer.showBody(leftBody);
    this.physicsViewer.showBody(rightBody);
    this.physicsViewer.showBody(backBody);
    this.physicsViewer.showBody(frontBody);
  }

  private addCentralObstacle(): void {
    const {
      containerWidth,
      containerHeight,
      containerDepth,
      containerWallThickness,
    } = this.config;

    const halfH = containerHeight / 2;

    // --- Base: cubo aplastado en el centro, cerca del suelo ---

    const baseSize   = Math.min(containerWidth, containerDepth) * 0.4;
    const baseHeight = containerWallThickness * 2;

    const baseMesh = MeshBuilder.CreateBox("centralBase", {
      width:  baseSize,
      depth:  baseSize,
      height: baseHeight,
    }, this.scene);

    const baseY = -halfH + baseHeight / 2;
    const basePosition = new Vector3(0, baseY, 0);

    const baseBody = this.createStaticBox(
      baseMesh,
      basePosition,
      new Vector3(baseSize, baseHeight, baseSize)
    );

    if (this.physicsViewer) {
      this.physicsViewer.showBody(baseBody);
    }

    // --- Palo: otro cubo estirado hacia arriba ---

    const pillarHeight = containerHeight * 0.6;
    const pillarWidth  = baseSize * 0.2;  // palo fino
    const pillarDepth  = baseSize * 0.2;

    const pillarMesh = MeshBuilder.CreateBox("centralPillar", {
      width:  pillarWidth,
      depth:  pillarDepth,
      height: pillarHeight,
    }, this.scene);

    const pillarY = baseY + baseHeight / 2 + pillarHeight / 2;
    const pillarPosition = new Vector3(0, pillarY, 0);

    const pillarBody = this.createStaticBox(
      pillarMesh,
      pillarPosition,
      new Vector3(pillarWidth, pillarHeight, pillarDepth)
    );

    if (this.physicsViewer) {
      this.physicsViewer.showBody(pillarBody);
    }
  }



  private registerExplosionInput(): void {
    const { containerHeight, containerWidth, explosionStrength } = this.config;
    const halfH = containerHeight / 2;

    // Puntos de explosión en X negativo y X positivo (1/3 del ancho)
    const negativeX = -containerWidth / 2.5;
    const positiveX =  containerWidth / 2.5;

    const negativeXExplosionPoint = new Vector3(negativeX, -halfH + 0.1, 0);
    const positiveXExplosionPoint = new Vector3(positiveX, -halfH + 0.1, 0);

    this.scene.onKeyboardObservable.add((kbInfo) => {
      if (kbInfo.type !== KeyboardEventTypes.KEYDOWN) {
        return;
      }

      switch (kbInfo.event.code) {
        case "KeyA":
          // Explosión desde el lado X negativo
          this.applyExplosionFromPoint(negativeXExplosionPoint, explosionStrength);
          break;
        case "KeyD":
          // Explosión desde el lado X positivo
          this.applyExplosionFromPoint(positiveXExplosionPoint, explosionStrength);
          break;
      }
    });
  }

  private applyExplosionFromPoint(explosionPoint: Vector3, baseStrength: number): void {
    const { containerHeight } = this.config;

    const MAX_RADIUS = containerHeight;
    const MIN_FACTOR = 0.1;

    // Cuánto peso extra le damos al eje X
    const xBias = 5; // prueba 2, 3, etc.

    for (let i = 0; i < this.innerCubes.length; i++) {
      const cube = this.innerCubes[i];
      const agg  = this.cubeAggs[i];

      const cubePos = cube.getAbsolutePosition();

      let dir = cubePos.subtract(explosionPoint);
      let dist = dir.length();

      if (dist < 0.0001) {
        dir = new Vector3(0, 1, 0);
        dist = 0.0001;
      }

      const clampedDist  = Math.min(dist, MAX_RADIUS);
      const linearFactor = 1 - clampedDist / MAX_RADIUS;
      const falloff      = Math.max(MIN_FACTOR, linearFactor);

      // 💥 Sesgamos hacia X antes de normalizar
      dir = new Vector3(
        dir.x * xBias, // damos más peso a X
        dir.y,
        dir.z
      );

      // Empuje extra hacia arriba y normalizamos
      dir = dir.add(new Vector3(0, 0.5, 0)).normalize();

      const impulse = dir.scale(baseStrength * falloff);
      agg.body.applyImpulse(impulse, cubePos);
    }
  }


  private setupPhysicsViewer(): void {
    // ya inicializado en buildWorld
  }

  // ──────────────────────────────────────────
  // Helpers de instancia
  // ──────────────────────────────────────────

  private createStaticBox(
    mesh: Mesh,
    position: Vector3,
    size: Vector3
  ): PhysicsBody {
    const {
      containerFriction,
      containerRestitution,
    } = this.config;

    mesh.position = position.clone();
    mesh.computeWorldMatrix(true);

    const shape = new PhysicsShape(
      {
        type: PhysicsShapeType.BOX,
        parameters: {
          extents: size.clone(),
        },
      },
      this.scene
    );

    const body = new PhysicsBody(
      mesh,
      PhysicsMotionType.STATIC,
      false,
      this.scene
    );

    body.shape = shape;
    body.setMassProperties({ mass: 0 });

    shape.material = {
      friction:    containerFriction,
      restitution: containerRestitution,
    };

    this.staticBodies.push(body);

    return body;
  }

  // ──────────────────────────────────────────
  // Métodos para GUI (runtime)
  // ──────────────────────────────────────────

  public updateGravity(): void {
    const engine = this.scene.getPhysicsEngine();
    if (!engine) return;

    engine.setGravity(new Vector3(0, this.config.gravityY, 0));
  }

  public updateCubePhysics(): void {
    for (let i = 0; i < this.cubeAggs.length; i++) {
      const agg   = this.cubeAggs[i];
      const shape = this.cubeShapes[i];

      agg.body.setMassProperties({ mass: this.config.cubeMass });

      shape.material = {
        friction:    this.config.cubeFriction,
        restitution: this.config.cubeRestitution,
      };

      agg.body.setLinearDamping(this.config.cubeLinearDamping);
      agg.body.setAngularDamping(this.config.cubeAngularDamping);
    }
  }

  public updateContainerPhysics(): void {
    for (const body of this.staticBodies) {
      const shape = body.shape as PhysicsShape;
      if (!shape) continue;

      shape.material = {
        friction:    this.config.containerFriction,
        restitution: this.config.containerRestitution,
      };
    }
  }

  getConfig(): PhysicsConfig {
    return this.config;
  }

  // ──────────────────────────────────────────
  // GUI de debug
  // ──────────────────────────────────────────

  private initDebugGui(): void {
    if (this.gui) return;

    const gui = new GUI();
    this.gui = gui;

    const worldFolder = gui.addFolder("World");
    worldFolder.add(this.config, "gravityY", -20, 0, 0.1).onChange(() => {
      this.updateGravity();
    });

    const containerFolder = gui.addFolder("Container");
    containerFolder
      .add(this.config, "containerFriction", 0, 2, 0.01)
      .onChange(() => this.updateContainerPhysics());
    containerFolder
      .add(this.config, "containerRestitution", 0, 1, 0.01)
      .onChange(() => this.updateContainerPhysics());

    const cubeFolder = gui.addFolder("Cube");
    cubeFolder.add(this.config, "cubeMass", 0.1, 10, 0.1)
      .onChange(() => this.updateCubePhysics());
    cubeFolder.add(this.config, "cubeFriction", 0, 2, 0.01)
      .onChange(() => this.updateCubePhysics());
    cubeFolder.add(this.config, "cubeRestitution", 0, 1, 0.01)
      .onChange(() => this.updateCubePhysics());
    cubeFolder.add(this.config, "cubeLinearDamping", 0, 1, 0.01)
      .onChange(() => this.updateCubePhysics());
    cubeFolder.add(this.config, "cubeAngularDamping", 0, 1, 0.01)
      .onChange(() => this.updateCubePhysics());

    const explosionFolder = gui.addFolder("Explosion");
    explosionFolder.add(this.config, "explosionStrength", 0, 30, 0.5);

    const rotationFolder = gui.addFolder("Rotation");
    rotationFolder.add(this.config, "rotationBaseFactor", 0, 2, 0.01);
    rotationFolder.add(this.config, "rotationSmoothing", 0, 1, 0.01);
    rotationFolder.add(this.config, "rotationMinSpeed", 0, 1, 0.001);
  }

  private destroyDebugGui(): void {
    if (!this.gui) return;

    this.gui.destroy();
    this.gui = undefined;
  }

  private registerBuoyancyRotationEffect(): void {
    const lastDirs: (Vector3 | null)[] = this.cubeAggs.map(() => null);
    const rotationSigns: number[]      = this.cubeAggs.map(() => 1);

    this.scene.onBeforeRenderObservable.add(() => {
      const {
        rotationBaseFactor,
        rotationSmoothing,
        rotationMinSpeed,
      } = this.config;

      for (let i = 0; i < this.cubeAggs.length; i++) {
        const agg  = this.cubeAggs[i];
        const body = agg.body;

        const linearVel = body.getLinearVelocity();
        if (!linearVel) continue;

        const speed = linearVel.length();
        if (speed < rotationMinSpeed) continue;

        const dir = linearVel.normalize();

        const lastDir = lastDirs[i];
        if (lastDir) {
          const changedX = dir.x * lastDir.x < 0;
          const changedY = dir.y * lastDir.y < 0;
          const changedZ = dir.z * lastDir.z < 0;

          if (changedX || changedY || changedZ) {
            const shouldFlip = Math.random() < 0.5;
            if (shouldFlip) {
              rotationSigns[i] *= -1;
            }
          }
        }
        lastDirs[i] = dir.clone();

        let axis = Vector3.Cross(dir, Vector3.Up());
        if (axis.lengthSquared() < 1e-4) {
          axis = new Vector3(1, 0, 0);
        }
        axis.normalize();

        const effectiveFactor = rotationBaseFactor * rotationSigns[i];
        const targetAngVel = axis.scale(speed * effectiveFactor);

        const currentAngVel = body.getAngularVelocity() ?? Vector3.Zero();
        const newAngVel = Vector3.Lerp(currentAngVel, targetAngVel, rotationSmoothing);

        body.setAngularVelocity(newAngVel);
      }
    });
  }
}
