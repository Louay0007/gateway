# 3D Typography Craft (Liquid Chrome, Inflated Y2K, Glass & Sculpted Metal)

How to create expressive, gallery-grade **3D poster typography** in Three.js that looks like Cinema 4D / Blender studio renders—never bland gray plastic.

---

## 1. The Secret to Real 3D Chrome: High-Contrast Studio Reflection Maps

Default `RoomEnvironment` produces soft, low-contrast reflections that make metallic 3D text look dull gray. Real liquid chrome requires **razor-sharp black-and-white studio light strips** plus 1–2 colored accent bars in an equirectangular `CanvasTexture`:

```js
function createChromeEnvMap(renderer, accentA = '#59D2FE', accentB = '#FF3B9A') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Deep studio black base for dramatic chrome contrast
  ctx.fillStyle = '#05060A';
  ctx.fillRect(0, 0, 1024, 512);

  // Crisp horizon reflection band (classic Y2K/C4D chrome signature)
  const horizon = ctx.createLinearGradient(0, 180, 0, 340);
  horizon.addColorStop(0, '#05060A');
  horizon.addColorStop(0.35, '#FFFFFF');
  horizon.addColorStop(0.49, '#0A0D14');
  horizon.addColorStop(0.55, accentA);
  horizon.addColorStop(0.72, '#05060A');
  horizon.addColorStop(0.88, accentB);
  horizon.addColorStop(1, '#05060A');
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 0, 1024, 512);

  // Overhead studio softbox strips for crisp specular bevel glints
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(90, 32, 340, 48);
  ctx.fillRect(590, 44, 310, 36);
  ctx.fillStyle = accentA;
  ctx.fillRect(210, 415, 240, 32);
  ctx.fillStyle = accentB;
  ctx.fillRect(620, 420, 220, 30);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex).texture;
  tex.dispose();
  return env;
}
```

---

## 2. Five 3D Poster Typography Material Presets

| Style | Key `MeshPhysicalMaterial` Settings | Best For |
| :--- | :--- | :--- |
| **Liquid Mercury Chrome** | `metalness: 1.0, roughness: 0.03, clearcoat: 1.0, iridescence: 0.5, envMapIntensity: 2.2` + high-contrast chrome envMap | K-Pop zines, Y2K albums, streetwear, nightlife |
| **Iridescent Holographic Foil** | `metalness: 0.95, roughness: 0.12, iridescence: 1.0, iridescenceIOR: 1.45, iridescenceThicknessRange: [150, 700]` | Electronic music, fashion, collectible drops |
| **Inflated Y2K Balloon / Jelly** | High `bevelThickness: 0.34, bevelSize: 0.18, bevelSegments: 16`, `metalness: 0.15, roughness: 0.08, clearcoat: 1.0` | Pop campaigns, playful brands, summer festivals |
| **Frosted Ice / Acrylic Glass** | `metalness: 0.05, roughness: 0.14, transparent: true, opacity: 0.65, clearcoat: 1.0, iridescence: 0.6` | Design exhibitions, tech launches, winter promos |
| **Brushed Gold / Titanium** | `color: 0xf2c96b, metalness: 0.98, roughness: 0.22, envMapIntensity: 1.6` | Luxury, cinema, awards, prestige events |

---

## 3. Making 3D Text Feel Art-Directed (Not Flat & Generic)

1. **Per-Letter Kinetic Stagger:** Instead of extruding one rigid flat string, extrude **each character as its own mesh** in a `THREE.Group` so you can give letters subtle arc curvature, alternating Y-tilt (`±0.08 rad`), slight Z-depth overlap, and optical kerning!
2. **Deep Sculpted Bevels:** Push `bevelThickness` (`0.18–0.32`), `bevelSize` (`0.09–0.15`), and `bevelSegments: 12+` so the edges catch razor-sharp specular highlights.
3. **Dramatic Hero Camera:** Shoot slightly from below (`camera.position.y = -0.55`) with a wider lens (`fov: 38–44`) so the 3D letters feel monumental and architectural.
4. **Post-FX Integration:** Pair the 3D `<canvas>` with a subtle `#promist-bloom` SVG highlight glow (`references/blur-and-distortion-fx.md`) and 1–2 additive `mix-blend-mode: screen` starburst lens flares on the sharpest specular corners.
