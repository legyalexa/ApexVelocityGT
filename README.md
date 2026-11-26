# Apex Velocity GT

A full-viewport 3D racing game built with **Three.js**, **React**, **TypeScript**, **Express**, and **WebSockets**, featuring realistic 6-speed car physics, multiple procedural track environments, dynamic weather, a 3D customizable garage, real-time online multiplayer, competitive leaderboards, and a standalone downloadable Windows `.exe` package.

---

## Features

- **Realistic Vehicle Physics (`src/game/physics.ts`)**
  - Fixed-substep dynamics with a 6-speed automatic gearbox, RPM torque curve, aerodynamic drag, rolling resistance, and longitudinal weight transfer.
  - Progressive slip-angle lateral grip, handbrake drifting, surface grip differences (asphalt vs. off-track terrain), barrier collisions, and rechargeable nitrous boost.
  - Three camera modes (`Chase`, `Hood`, `Helicopter`) with exponential damping, speed-reactive FOV widening, corner roll, and impact camera shake.

- **Three 3D Circuits (`src/game/tracks.ts`)**
  - **Alpine Summit Circuit** — Mountain pass with elevation changes, pine forests, granite peaks, and sweeping hairpins.
  - **Redrock Canyon Loop** — Desert sandstone canyon with high-speed sweepers and late-apex braking zones.
  - **Neo-Harbor Night GP** — Floodlit port-side night street circuit with reflective wet-ready asphalt and harbor skyline towers.
  - Playable in **Championship Race** (vs. AI rivals), **Time Trial**, **Free Roam**, or **Online Multiplayer**.

- **Dynamic Weather System (`src/game/weather.ts`)**
  - **Clear**, **Dense Fog**, **Heavy Rain**, **Thunderstorm**, and **Dynamic** cycling.
  - Real-time impact on tire grip, braking distance, crosswind gusts, exponential fog visibility, road surface wetness/clearcoat reflections, 3D rain streaks, tire water spray, and thunderstorm lightning flashes.

- **3D Showroom Garage (`src/components/GarageModal.tsx`, `src/game/carModel.ts`)**
  - Interactive 360° orbit turntable showcasing composite multi-part procedural GT cars.
  - Four car chassis (`Apex GT-R`, `Stradale V10`, `Cyclone RS`, `Hyperion GT`), custom paint colors, metallic/matte/pearl finishes, rim finishes, and 3-tier upgrades across Engine, Tires, Suspension & Brakes, Aero & GT Wing (with live 3D wing changes), and Nitrous Boost.

- **Online Multiplayer & Leaderboards (`server.ts`, `src/services/`)**
  - Real-time WebSocket race lobbies (`/ws`) supporting room creation, room codes, ready checks, synchronized race starts, and 20 Hz state interpolation.
  - Persistent server-side leaderboards (`GET/POST /api/leaderboards`) filterable by circuit and weather, with an automatic `localStorage` fallback when playing offline.

- **Standalone Windows `.exe` Export (`GET /api/download-desktop-bundle`)**
  - Packages the compiled production build into a self-contained `ApexVelocityGT.exe` inside `ApexVelocityGT-Windows.zip` for instant offline desktop play with zero external runtime dependencies.

- **Procedural Textures & Web Audio (`src/game/textures.ts`, `src/game/audio.ts`)**
  - 100% procedural PBR asphalt, normal/roughness maps, FIA curbing, carbon fiber, tire treads, terrain, and RPM-linked engine, tire screech, rain, thunder, boost, and countdown audio synthesis.

---

## Controls

| Key | Action |
| --- | --- |
| `W` / `Up Arrow` | Accelerate |
| `S` / `Down Arrow` | Brake / Reverse |
| `A` / `D` or `Left` / `Right` | Steer |
| `Space` | Handbrake Drift |
| `Shift` / `N` | Nitrous Boost |
| `C` | Cycle Camera (`Chase` / `Hood` / `Helicopter`) |
| `R` | Reset Car to Track |
| `M` | Mute / Unmute Audio |
| `Esc` | Pause Menu |

---

## Getting Started

### Prerequisites

- **Node.js** 20+ (tested on Node.js 22)
- **npm**

### Install & Run Locally

```bash
npm install
npm run dev
```

The app and WebSocket server run together at `http://localhost:3000`.

### Build for Production

```bash
npm run build
npm run lint
npm start
```

> Note: Building the standalone Windows `.exe` via **Desktop App** in the UI requires `npm run build` to have generated `dist/` and uses `desktop-bin/neutralino-win_x64.exe`.

---

## Project Structure

```text
├── server.ts                  # Express server, WebSocket multiplayer (/ws), leaderboards API, EXE packager
├── desktop-bin/               # Neutralinojs Windows x64 executable template
├── data/                      # Persistent JSON leaderboard storage (created at runtime)
├── src/
│   ├── App.tsx                # Game shell, state coordination, WebGL mount lifecycle
│   ├── types/game.ts          # Shared TypeScript interfaces
│   ├── game/
│   │   ├── RacingEngine.ts    # Three.js scene, camera rig, gameplay & showcase loops
│   │   ├── physics.ts         # Vehicle physics, collisions, lap validation, AI driver
│   │   ├── tracks.ts          # Spline track generator, terrain, curbs, instanced props
│   │   ├── carModel.ts        # Multi-part procedural 3D GT car builder
│   │   ├── weather.ts         # Weather transitions, rain streaks, lightning, particle pool
│   │   ├── textures.ts        # Procedural CanvasTexture generators
│   │   ├── audio.ts           # Procedural Web Audio engine & effects
│   │   └── constants.ts       # Car specs, upgrades, track metadata, weather profiles
│   ├── services/
│   │   ├── api.ts             # Leaderboards & localStorage persistence
│   │   └── multiplayer.ts     # WebSocket client
│   └── components/            # TitleScreen, RaceHUD, GarageModal, MultiplayerModal, etc.
└── package.json
```

---

## License

Apache-2.0
