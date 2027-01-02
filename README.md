# Polyscope

A lightweight, 100% client-side WebGL 3D model inspector built for quickly checking 3D print meshes and assets directly in the browser—no backend, no uploads, no accounts.

**Live Demo:** [https://jaganganesh.github.io/polyscope/](https://jaganganesh.github.io/polyscope/)

## Features

- **Local-First Multi-Format Loading:** Drop `.glb`, `.gltf`, `.obj` (with `.mtl` and textures), or `.stl` files—or drag an entire folder straight onto the viewport.
- **Inspection Render Modes:** Switch seamlessly between **Mesh**, **Edge** (`EdgesGeometry` crease overlay), and **Vertex** (strided point-cloud) passes.
- **Lighting & Procedural Reflections:** Toggle **Studio**, **Daylight**, and **Moody** presets with dynamic shadow frustum fitting and procedural `RoomEnvironment` PMREM reflections.
- **Non-Destructive PBR Material Overrides:** Preview **Clay**, **Plastic**, **Metal**, or custom base color, roughness, and metalness values in real time, then reset back to original textures anytime.
- **Viewport Tools:** Smooth turntable rotation, bounding-box helper, toggleable reference grid, live geometry stats HUD (vertices, triangles, raw X × Y × Z dimensions), and one-click PNG snapshots.

## Keyboard Shortcuts

| Key             | Action                                          |
| --------------- | ----------------------------------------------- |
| `1` / `2` / `3` | Switch to **Mesh** / **Edge** / **Vertex** mode |
| `R`             | Reset camera framing                            |
| `Space`         | Toggle turntable auto-rotation                  |
| `B`             | Toggle bounding box overlay                     |
| `G`             | Toggle reference grid                           |
| `M`             | Toggle PBR Material panel                       |

## Development

```bash
npm install
npm run dev
```

### Quality Gates

```bash
npm run format      # Format with Prettier
npm run check       # Prettier check + Oxlint + TypeScript + Vitest
npm run build       # Production Vite build
```

## Support & Sponsor

Polyscope is free, open-source software with no ads, trackers, or paywalls. If it saves you time before slicing or inspecting 3D assets, consider supporting development on [GitHub Sponsors](https://github.com/sponsors/jaganganesh).

## License & Policies

Copyright (C) 2027 Jagan Ganesh.

- **License:** See [LICENSE](./LICENSE)
- **Privacy Policy:** See [PRIVACY.md](./PRIVACY.md)
- **Terms of Use:** See [TERMS.md](./TERMS.md)

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
