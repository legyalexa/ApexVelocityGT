import React, { useMemo } from 'react';
import { Camera, CloudRain, Pause, Sun, Volume2, VolumeX } from 'lucide-react';
import { formatLapTime } from '../services/api';
import { CameraMode, GameMode, HudTelemetry } from '../types/game';

interface RaceHUDProps {
  telemetry: HudTelemetry | null;
  gameMode: GameMode;
  cameraMode: CameraMode;
  muted: boolean;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onTouchControl: (key: 'left' | 'right' | 'gas' | 'brake' | 'boost' | 'drift', pressed: boolean) => void;
}

export const RaceHUD: React.FC<RaceHUDProps> = ({
  telemetry,
  gameMode,
  cameraMode,
  muted,
  onCycleCamera,
  onToggleMute,
  onPause,
  onTouchControl,
}) => {
  const minimapData = useMemo(() => {
    if (!telemetry || telemetry.minimapPoints.length === 0) return null;
    const pts = telemetry.minimapPoints;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const span = Math.max(maxX - minX, maxZ - minZ, 1);
    const pad = 12;
    const size = 120;
    const scale = (size - pad * 2) / span;
    const mapCoord = (x: number, z: number) => ({
      sx: pad + (x - minX) * scale,
      sy: pad + (z - minZ) * scale,
    });
    const pathD =
      pts
        .map((p, i) => {
          const { sx, sy } = mapCoord(p.x, p.z);
          return `${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
        })
        .join(' ') + ' Z';
    return { pathD, mapCoord };
  }, [telemetry?.minimapPoints]);

  if (!telemetry) return null;

  const rpmPct = Math.max(0, Math.min(1, (telemetry.rpm - 1000) / 7500));
  const arcLen = 220;
  const arcDash = rpmPct * arcLen;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-6">
      {/* Top Perimeter Clusters */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Position, Lap & Timing */}
        <div className="bg-[#090b10]/85 border border-white/10 rounded-xl px-4 py-3 flex items-center gap-5">
          {gameMode !== 'freeroam' && (
            <>
              <div>
                <div className="text-[11px] text-slate-400">Position</div>
                <div className="font-display font-bold text-2xl tabular-nums text-white leading-tight">
                  P{telemetry.position}
                  <span className="text-sm font-medium text-slate-400">/{telemetry.totalRacers}</span>
                </div>
              </div>
              <div className="h-8 w-px bg-white/10" />
              <div>
                <div className="text-[11px] text-slate-400">Lap</div>
                <div className="font-display font-bold text-2xl tabular-nums text-amber-400 leading-tight">
                  {telemetry.lap}
                  <span className="text-sm font-medium text-slate-400">/{telemetry.totalLaps}</span>
                </div>
              </div>
              <div className="h-8 w-px bg-white/10" />
            </>
          )}

          <div className="space-y-0.5">
            <div className="flex items-center justify-between gap-4 text-xs">
              <span className="text-slate-400">Current</span>
              <span className="font-mono-num text-white">{formatLapTime(telemetry.currentLapMs)}</span>
            </div>
            <div className="flex items-center justify-between gap-4 text-xs">
              <span className="text-slate-400">Best</span>
              <span className="font-mono-num text-emerald-400">{formatLapTime(telemetry.bestLapMs)}</span>
            </div>
          </div>
        </div>

        {/* Top-Right: Minimap, Weather & Interactive Controls */}
        <div className="flex items-start gap-3">
          <div className="bg-[#090b10]/85 border border-white/10 rounded-xl px-3.5 py-2.5 flex items-center gap-3">
            {telemetry.activeWeather === 'clear' ? (
              <Sun className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <CloudRain className="w-4 h-4 text-cyan-400 shrink-0" />
            )}
            <div className="text-xs leading-tight">
              <div className="font-semibold text-white">{telemetry.weatherLabel}</div>
              <div className="text-slate-400 tabular-nums">{telemetry.gripPercent}% Tire Grip</div>
            </div>
          </div>

          {minimapData && (
            <div className="hidden sm:block bg-[#090b10]/85 border border-white/10 rounded-xl p-1.5">
              <svg width="120" height="120" viewBox="0 0 120 120">
                <path
                  d={minimapData.pathD}
                  fill="none"
                  stroke="#334155"
                  strokeWidth="5"
                  strokeLinejoin="round"
                />
                <path
                  d={minimapData.pathD}
                  fill="none"
                  stroke="#94a3b8"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                {telemetry.racerDots.map((dot) => {
                  const { sx, sy } = minimapData.mapCoord(dot.x, dot.z);
                  return (
                    <circle
                      key={dot.id}
                      cx={sx}
                      cy={sy}
                      r={dot.isPlayer ? 4.5 : 3}
                      fill={dot.isPlayer ? '#f59e0b' : '#38bdf8'}
                      stroke="#090b10"
                      strokeWidth="1.2"
                    />
                  );
                })}
              </svg>
            </div>
          )}

          <div className="pointer-events-auto flex flex-col gap-1.5">
            <button
              type="button"
              onClick={onPause}
              title="Pause (Esc)"
              className="p-2.5 bg-[#090b10]/90 hover:bg-slate-800 border border-white/12 rounded-lg text-slate-200 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onCycleCamera}
              title={`Camera: ${cameraMode} (C)`}
              className="p-2.5 bg-[#090b10]/90 hover:bg-slate-800 border border-white/12 rounded-lg text-slate-200 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title="Mute / Unmute (M)"
              className="p-2.5 bg-[#090b10]/90 hover:bg-slate-800 border border-white/12 rounded-lg text-slate-200 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Center Status (Countdown or Off-Track Warning only) */}
      <div className="flex flex-col items-center justify-center">
        {telemetry.countdownValue >= 0 && (
          <div className="font-display font-bold text-7xl md:text-8xl tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]">
            {telemetry.countdownValue === 0 ? (
              <span className="text-emerald-400">GO!</span>
            ) : (
              <span className="text-amber-400 tabular-nums">{telemetry.countdownValue}</span>
            )}
          </div>
        )}
        {telemetry.countdownValue < 0 && telemetry.offTrack && (
          <div className="px-4 py-1.5 bg-red-950/85 border border-red-500/40 rounded-lg text-xs font-semibold text-red-200">
            Off-Track Surface · Reduced Traction
          </div>
        )}
      </div>

      {/* Bottom Perimeter: Touch Controls (mobile/tablet) + Speedometer/Tachometer Cluster */}
      <div className="flex items-end justify-between gap-4">
        {/* Touch Controls on small/touch viewports + Desktop Hint */}
        <div className="flex flex-col gap-2">
          <div className="pointer-events-auto flex md:hidden items-center gap-2">
            <button
              type="button"
              onPointerDown={() => onTouchControl('left', true)}
              onPointerUp={() => onTouchControl('left', false)}
              onPointerLeave={() => onTouchControl('left', false)}
              className="w-12 h-12 bg-[#090b10]/85 border border-white/15 rounded-lg text-white font-bold"
            >
              ◀
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchControl('right', true)}
              onPointerUp={() => onTouchControl('right', false)}
              onPointerLeave={() => onTouchControl('right', false)}
              className="w-12 h-12 bg-[#090b10]/85 border border-white/15 rounded-lg text-white font-bold"
            >
              ▶
            </button>
          </div>
          <div className="hidden md:block text-xs text-slate-300/80 bg-[#090b10]/70 px-3 py-1.5 rounded-lg border border-white/10">
            WASD / Arrows Drive · Space Drift · Shift Nitro · C Cam ({cameraMode}) · R Reset
          </div>
        </div>

        {/* Bottom-Right Digital Tachometer & Speedometer */}
        <div className="flex items-end gap-3">
          <div className="pointer-events-auto flex md:hidden items-center gap-2">
            <button
              type="button"
              onPointerDown={() => onTouchControl('brake', true)}
              onPointerUp={() => onTouchControl('brake', false)}
              onPointerLeave={() => onTouchControl('brake', false)}
              className="px-4 h-12 bg-red-950/85 border border-red-500/30 rounded-lg text-xs font-bold text-red-200"
            >
              BRAKE
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchControl('boost', true)}
              onPointerUp={() => onTouchControl('boost', false)}
              onPointerLeave={() => onTouchControl('boost', false)}
              className="px-4 h-12 bg-cyan-950/85 border border-cyan-500/30 rounded-lg text-xs font-bold text-cyan-200"
            >
              NITRO
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchControl('gas', true)}
              onPointerUp={() => onTouchControl('gas', false)}
              onPointerLeave={() => onTouchControl('gas', false)}
              className="px-5 h-12 bg-amber-500 border border-amber-400 rounded-lg text-xs font-bold text-slate-950"
            >
              GAS
            </button>
          </div>

          <div className="bg-[#090b10]/88 border border-white/10 rounded-xl px-4 py-3 flex items-center gap-4">
            {/* Curved SVG RPM Gauge */}
            <div className="relative w-28 h-20 flex flex-col items-center justify-end">
              <svg viewBox="0 0 120 76" className="w-28 h-20 overflow-visible">
                <path
                  d="M 14 68 A 48 48 0 1 1 106 68"
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
                <path
                  d="M 14 68 A 48 48 0 1 1 106 68"
                  fill="none"
                  stroke={rpmPct > 0.85 ? '#ef4444' : '#f59e0b'}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${arcDash} ${arcLen}`}
                />
              </svg>
              <div className="absolute bottom-1 text-center">
                <div className="font-display font-bold text-3xl tabular-nums text-white leading-none">
                  {telemetry.speedKmh}
                </div>
                <div className="text-[10px] font-medium text-slate-400">KM/H</div>
              </div>
            </div>

            <div className="space-y-2 min-w-[74px]">
              <div className="flex items-baseline justify-between">
                <span className="text-[11px] text-slate-400">Gear</span>
                <span className="font-display font-bold text-2xl tabular-nums text-amber-400">
                  {telemetry.gear}
                </span>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Nitro</span>
                  <span className="font-mono-num text-cyan-400">{telemetry.nitro}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-100"
                    style={{ width: `${telemetry.nitro}%` }}
                  />
                </div>
              </div>
              {telemetry.isDrifting && (
                <div className="text-[11px] font-semibold text-amber-400 text-right">DRIFT</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
