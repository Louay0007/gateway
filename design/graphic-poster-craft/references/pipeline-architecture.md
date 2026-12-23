# Dual-Mode Poster Pipeline Architecture

Use this guide to choose the right technical pipeline depending on whether the user provides **reference images** or wants a **zero-image procedural / 3D poster**.

---

## Mode A: Reference-Image Pipeline (Photo / Product → Poster)

When the user supplies a reference photo, product shot, or brand visual:

1. **Extract a High-Contrast 3-Color System (Zero Dependencies)**
   Run the bundled analyzer script on the reference image:
   ```bash
   node scripts/analyze-reference.mjs path/to/reference.jpg
   ```
   This extracts a perceptually balanced `--bg`, `--ink`, and `--accent` palette with verified WCAG contrast ratios directly from the image.

2. **Isolate the Hero Subject (for 2.5D Depth Sandwich Tucking)**
   To place oversized backdrop typography (`z-index: 2`) *behind* the user's subject (`z-index: 4`):
   - **Best Quality (MIT, Recommended):** `rembg` with **BiRefNet** (`pip install rembg[cli]` → `rembg i -m birefnet-general input.jpg hero-cutout.png`), or pass `--cutout` to `scripts/analyze-reference.mjs`. Handles flyaway hair, glass, and complex product silhouettes cleanly.
   - **JS-Only Alternative:** `@imgly/background-removal-node` (pure Node/ONNX, no Python; note AGPL license for commercial SaaS).

3. **Smart Framing & Print Finishing (Optional Node Stack)**
   - **`smartcrop-sharp` + `sharp`**: Auto-detects faces and focal points for full-bleed editorial crops, applies duotone/grading, and embeds **300 DPI** print metadata or CMYK ICC profiles.
   - **`culori`**: Programmatic OKLCH color interpolation and contrast-guaranteed tint scales.

---

## Mode B: Zero-Image 3D PBR Mode (Realistic Procedural Hero in ~1–2s)

When no reference photo is provided, generate a studio-lit 3D hero object directly inside Layer 4 (`z-index: 4`) using **Three.js (`WebGLRenderer`) + `RoomEnvironment` + `MeshPhysicalMaterial`**:

### Why This Stack Wins
- **Instant Studio Lighting (`RoomEnvironment`)**: Procedural softbox environment map with zero external `.hdr` downloads—gives chrome, glass, ceramic, and anodized metal believable studio reflections immediately.
- **Physically-Based Tactile Materials (`MeshPhysicalMaterial`)**: Combine `metalness`, `roughness`, `clearcoat`, `iridescence`, and `transmission` for sculptural chrome, frosted glass, matte clay, or lacquered hardware.
- **Transparent Layering (`alpha: true`)**: Renders onto a transparent `<canvas>` so giant backdrop typography (`z-index: 2`) passes cleanly *behind* the 3D object while foreground copy and surface grain (`z-index: 5–6`) sit cleanly *in front*.
- **Sub-2-Second Export**: `scripts/export-poster.mjs` launches Chrome with `--use-gl=angle` (hardware WebGL) and awaits `window.__POSTER_READY__`.

### Required Synchronization Pattern for Three.js Posters

Always expose `window.__POSTER_READY__` and use `preserveDrawingBuffer: true` so the headless exporter never captures a blank frame:

```js
window.__POSTER_READY__ = new Promise(async (resolve) => {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(2);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  renderer.compile(scene, camera);
  for (let i = 0; i < 3; i++) {
    renderer.render(scene, camera);
    await new Promise((r) => requestAnimationFrame(r));
  }
  resolve();
});
```

### Procedural 3D Geometry Toolkit
- **Vessels, bottles, cups, vases:** `THREE.LatheGeometry`
- **3D sculptural typography & architectural slabs:** `THREE.ExtrudeGeometry`
- **Machined enclosures & boolean cutouts:** `three-bvh-csg`
- **Organic liquid chrome / iridescent ribbons:** `THREE.TorusKnotGeometry` or displaced `IcosahedronGeometry` with `simplex-noise`
- **Pre-made 3D assets:** `GLTFLoader` with any `.glb` file

### When to Escalate to Offline Raytracing
- **Blender Headless (`blender --background --python render.py`, Cycles)**: Use only when you need true multi-bounce glass caustics or studio product photography and can afford 10s–3min render time.
- **Avoid `three-gpu-pathtracer` on CPU/SwiftShader**: It stalls severely without a dedicated GPU.

---

## Extra 2D Tactile & Generative Libraries

- **`rough.js`** (~9KB): Hand-drawn ink strokes, sketchy borders, and cross-hatching for *Tactile Craft* and *Punk Zine* styles.
- **GLSL Fragment Shaders (`three` / `ogl`)**: Real-time 45° CMYK halftone screens, risograph misregistration, and liquid distortion.
- **`opentype.js`**: Converts display typography into raw SVG paths for sliced/distorted zine cutouts or 3D extrusion.
