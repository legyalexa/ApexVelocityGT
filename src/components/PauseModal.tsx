import React from 'react';
import { Camera, Home, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { CameraMode, WeatherType } from '../types/game';

interface PauseModalProps {
  cameraMode: CameraMode;
  weather: WeatherType;
  muted: boolean;
  allowWeatherChange: boolean;
  onResume: () => void;
  onRestart: () => void;
  onCycleCamera: () => void;
  onChangeWeather: (w: WeatherType) => void;
  onToggleMute: () => void;
  onExitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  cameraMode,
  weather,
  muted,
  allowWeatherChange,
  onResume,
  onRestart,
  onCycleCamera,
  onChangeWeather,
  onToggleMute,
  onExitToTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md bg-[#0d1119] border border-white/15 rounded-2xl p-6 space-y-5">
        <div className="border-b border-white/10 pb-3">
          <h2 className="font-display font-bold text-2xl text-white">Session Paused</h2>
          <p className="text-xs text-slate-400">Adjust camera, weather, or audio settings</p>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm rounded-lg flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Driving</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onCycleCamera}
              className="py-2.5 px-3 bg-slate-900 hover:bg-slate-800 border border-white/10 rounded-lg text-xs font-semibold text-white flex items-center justify-center gap-2 capitalize cursor-pointer"
            >
              <Camera className="w-4 h-4 text-cyan-400" />
              <span>Cam: {cameraMode}</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className="py-2.5 px-3 bg-slate-900 hover:bg-slate-800 border border-white/10 rounded-lg text-xs font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
              <span>{muted ? 'Audio Muted' : 'Audio On'}</span>
            </button>
          </div>

          {allowWeatherChange && (
            <div className="space-y-1.5 pt-1">
              <div className="text-xs text-slate-400">Live Weather Override</div>
              <div className="grid grid-cols-5 gap-1 p-1 bg-slate-900 rounded-lg border border-white/10">
                {(['clear', 'fog', 'rain', 'storm', 'dynamic'] as WeatherType[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onChangeWeather(w)}
                    className={`py-1.5 text-[11px] font-semibold rounded capitalize cursor-pointer ${
                      weather === w ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={onRestart}
              className="py-2.5 px-3 bg-slate-900 hover:bg-slate-800 border border-white/10 rounded-lg text-xs font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restart</span>
            </button>

            <button
              type="button"
              onClick={onExitToTitle}
              className="py-2.5 px-3 bg-slate-900 hover:bg-red-950 border border-white/10 rounded-lg text-xs font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>Main Menu</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
