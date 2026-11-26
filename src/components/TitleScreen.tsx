import React from 'react';
import { Download, Globe, Play, Trophy, Volume2, VolumeX, Wrench } from 'lucide-react';
import { TRACKS } from '../game/constants';
import { GameMode, TrackId, WeatherType } from '../types/game';

interface TitleScreenProps {
  driverName: string;
  onDriverNameChange: (name: string) => void;
  selectedTrack: TrackId;
  onSelectTrack: (track: TrackId) => void;
  selectedWeather: WeatherType;
  onSelectWeather: (weather: WeatherType) => void;
  selectedMode: GameMode;
  onSelectMode: (mode: GameMode) => void;
  credits: number;
  muted: boolean;
  onToggleMute: () => void;
  onStartPlay: () => void;
  onOpenGarage: () => void;
  onOpenMultiplayer: () => void;
  onOpenLeaderboard: () => void;
  onOpenDownload: () => void;
}

const WEATHER_OPTIONS: Array<{ id: WeatherType; label: string }> = [
  { id: 'clear', label: 'Clear' },
  { id: 'fog', label: 'Fog' },
  { id: 'rain', label: 'Rain' },
  { id: 'storm', label: 'Storm' },
  { id: 'dynamic', label: 'Dynamic' },
];

const MODE_OPTIONS: Array<{ id: GameMode; label: string }> = [
  { id: 'race', label: 'Championship Race' },
  { id: 'timetrial', label: 'Time Trial' },
  { id: 'freeroam', label: 'Free Roam' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  driverName,
  onDriverNameChange,
  selectedTrack,
  onSelectTrack,
  selectedWeather,
  onSelectWeather,
  selectedMode,
  onSelectMode,
  credits,
  muted,
  onToggleMute,
  onStartPlay,
  onOpenGarage,
  onOpenMultiplayer,
  onOpenLeaderboard,
  onOpenDownload,
}) => {
  const track = TRACKS[selectedTrack];

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 md:p-10">
      {/* Subtle left atmospheric gradient scrim so left lockup stays readable without hiding the 3D car */}
      <div
        className="absolute inset-y-0 left-0 w-full md:w-[520px] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(9, 11, 16, 0.92) 0%, rgba(9, 11, 16, 0.72) 65%, rgba(9, 11, 16, 0) 100%)',
        }}
      />

      {/* Top Row: Brand Lockup & Utility Controls */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="pointer-events-auto max-w-md">
          {/* Bespoke inline SVG Title Lockup */}
          <svg
            viewBox="0 0 420 74"
            className="w-[300px] md:w-[380px] h-auto"
            aria-label="Apex Velocity GT"
          >
            <polygon points="0,12 24,12 14,56 0,56" fill="#f59e0b" />
            <polygon points="29,12 42,12 32,56 19,56" fill="#ef4444" />
            <text
              x="54"
              y="39"
              fill="#f8fafc"
              fontFamily="'Chakra Petch', sans-serif"
              fontWeight="700"
              fontStyle="italic"
              fontSize="34"
              letterSpacing="1.5"
            >
              APEX VELOCITY
            </text>
            <text
              x="56"
              y="60"
              fill="#94a3b8"
              fontFamily="'Chakra Petch', sans-serif"
              fontWeight="600"
              fontSize="13"
              letterSpacing="4.5"
            >
              3D GT CHAMPIONSHIP
            </text>
          </svg>
        </div>

        <div className="pointer-events-auto flex items-center gap-3">
          <div className="px-3 py-2 bg-[#090b10]/90 border border-white/10 rounded-lg text-sm font-mono-num text-amber-400 whitespace-nowrap shrink-0">
            {credits.toLocaleString()} CR
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="p-2.5 bg-[#090b10]/90 border border-white/10 rounded-lg text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Left Staging Column */}
      <div className="relative z-10 pointer-events-auto w-full max-w-[430px] space-y-4 my-auto">
        <div className="bg-[#090b10]/88 border border-white/10 rounded-xl p-5 space-y-4">
          {/* Driver Callsign */}
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="driver-name-input" className="text-xs font-medium text-slate-400 shrink-0">
              Driver Callsign
            </label>
            <input
              id="driver-name-input"
              type="text"
              maxLength={20}
              value={driverName}
              onChange={(e) => onDriverNameChange(e.target.value)}
              className="w-48 px-3 py-1.5 text-sm font-medium bg-slate-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Mode Tabs */}
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-400">Session Mode</div>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-900/90 rounded-lg border border-white/10">
              {MODE_OPTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMode(m.id)}
                  className={`px-2 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                    selectedMode === m.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Track Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="font-medium">Circuit</span>
              <span className="tabular-nums text-slate-300">
                {track.location} · {(track.lengthMeters / 1000).toFixed(2)} km
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(TRACKS) as TrackId[]).map((tid) => (
                <button
                  key={tid}
                  type="button"
                  onClick={() => onSelectTrack(tid)}
                  className={`px-2.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap truncate cursor-pointer ${
                    selectedTrack === tid
                      ? 'bg-slate-800 border-amber-500 text-white'
                      : 'bg-slate-900/70 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {TRACKS[tid].name.split(' ')[0]}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">{track.description}</p>
          </div>

          {/* Dynamic Weather Selector */}
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-400">Weather Conditions</div>
            <div className="grid grid-cols-5 gap-1 p-1 bg-slate-900/90 rounded-lg border border-white/10">
              {WEATHER_OPTIONS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onSelectWeather(w.id)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    selectedWeather === w.id
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          {/* Primary CTA */}
          <button
            type="button"
            onClick={onStartPlay}
            className="w-full py-3.5 px-5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base tracking-wide rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {selectedMode === 'freeroam'
                ? 'Start Free Roam'
                : selectedMode === 'timetrial'
                  ? 'Start Time Trial'
                  : 'Start Race'}
            </span>
          </button>
        </div>

        {/* Feature Navigation Row */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onOpenGarage}
            className="px-4 py-2.5 bg-[#090b10]/90 hover:bg-slate-800 border border-white/12 rounded-lg text-sm font-medium text-slate-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Wrench className="w-4 h-4 text-amber-400" />
            <span>Garage</span>
          </button>
          <button
            type="button"
            onClick={onOpenMultiplayer}
            className="px-4 py-2.5 bg-[#090b10]/90 hover:bg-slate-800 border border-white/12 rounded-lg text-sm font-medium text-slate-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Globe className="w-4 h-4 text-cyan-400" />
            <span>Multiplayer</span>
          </button>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="px-4 py-2.5 bg-[#090b10]/90 hover:bg-slate-800 border border-white/12 rounded-lg text-sm font-medium text-slate-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-amber-400" />
            <span>Leaderboards</span>
          </button>
          <button
            type="button"
            onClick={onOpenDownload}
            className="px-4 py-2.5 bg-[#090b10]/90 hover:bg-slate-800 border border-white/12 rounded-lg text-sm font-medium text-slate-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            <span>Desktop App</span>
          </button>
        </div>
      </div>

      {/* Single Flat Control-Hint Line */}
      <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
        <span>
          WASD / Arrows Drive · Space Handbrake Drift · Shift Boost · C Camera · R Reset · Drag to Orbit
        </span>
      </div>
    </div>
  );
};
