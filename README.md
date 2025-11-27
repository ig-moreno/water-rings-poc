# Water Rings PoC– Babylon.js + Havok PoC

Small physics sandbox where several rings float inside a container and the player tries to “hook” them on a central obstacle using lateral explosions.

- 3D Engine: **Babylon.js** (`@babylonjs/core`)
- Physics: **Havok v2** (`@babylonjs/havok` + `HavokPlugin`)
- Debug GUI: **lil-gui**
- Language: **TypeScript**

---

## Features

- **Container volume**
  - Floor, ceiling and 4 walls (±X, ±Z).
  - All walls use static physics bodies (they collide but don’t move).

- **Dynamic rings**
  - Rings (torus meshes) with Havok physics.
  - Affected by gravity, collisions and impulse forces.
  - Custom “buoyancy-like” rotation effect based on linear velocity.

- **Central obstacle**
  - Thin base + vertical pole, both implemented as stretched boxes.
  - Static colliders, used as the target you try to hook the rings onto.

- **Explosions / controls**
  - Press **A**: explosion from the negative X side of the container.
  - Press **D**: explosion from the positive X side.
  - Impulse strength and falloff are configurable.

- **Debug tools**
  - **Physics viewer**: shows physics bodies for visual debugging.
  - **Axes viewer**: shows world axes (X red, Y green, Z blue).
  - **lil-gui panel** to tweak:
    - Gravity
    - Container friction / restitution
    - Ring mass, friction, restitution
    - Linear / angular damping
    - Explosion strength
    - Rotation effect parameters

---

## Getting started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Start your dev server (Vite, Webpack, etc.) pointing to the entry that creates `AppOne`:

   
   ```bash
   npm run dev
   ```

   ```ts
   const canvas = document.getElementById("renderCanvas") as HTMLCanvasElement;

   AppOne.create(canvas).then(app => {
     app.run();
     // Optional: app.debug(true); // to show the debug GUI
   });
   ```

3. Open the app in your browser:
   - Move the camera with mouse drag / wheel (ArcRotateCamera).
   - Press **A** / **D** to trigger explosions from left / right.
   - Use the GUI to tweak physics parameters at runtime.

---

## Notes

- This is a **proof of concept**, not a finished game.
- The goal is to explore:
  - Basic integration of Babylon.js with Havok v2.
  - Runtime tuning of physics parameters via GUI.
  - Behaviors that resemble floating / water-like motion with simple tricks.
