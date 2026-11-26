import React, { useState } from 'react';
import { ArrowLeft, Check, ChevronDown, ChevronUp, Play } from 'lucide-react';
import {
  CAR_PRESETS,
  computeCarSpecs,
  PAINT_SWATCHES,
  RIM_SWATCHES,
  UPGRADE_CATALOG,
} from '../game/constants';
import { CarPresetId, GarageConfig, PaintFinish, UpgradeLevels } from '../types/game';

interface GarageModalProps {
  config: GarageConfig;
  credits: number;
  unlockedCars: CarPresetId[];
  onChangeConfig: (next: GarageConfig) => void;
  onUnlockCar: (carId: CarPresetId, cost: number) => boolean;
  onBuyUpgrade: (key: keyof UpgradeLevels, nextLevel: number, cost: number) => boolean;
  onBack: () => void;
  onTestDrive: () => void;
}

type GarageTab = 'chassis' | 'paint' | 'upgrades';

export const GarageModal: React.FC<GarageModalProps> = ({
  config,
  credits,
  unlockedCars,
  onChangeConfig,
  onUnlockCar,
  onBuyUpgrade,
  onBack,
  onTestDrive,
}) => {
  const [tab, setTab] = useState<GarageTab>('upgrades');
  const [collapsed, setCollapsed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const specs = computeCarSpecs(config);
  const preset = CAR_PRESETS[config.carPreset];

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2600);
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5">
      {/* Top Minimal Spec Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="px-3.5 py-2 bg-[#090b10]/90 hover:bg-slate-800 border border-white/12 rounded-lg text-sm font-medium text-white flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <div className="bg-[#090b10]/90 border border-white/10 rounded-lg px-4 py-2">
            <div className="text-sm font-display font-bold text-white">
              {preset.name} <span className="text-amber-400 font-mono-num ml-1.5">PI {specs.performanceIndex}</span>
            </div>
            <div className="text-xs text-slate-400 tabular-nums">
              {specs.topSpeedKmh} km/h · {specs.massKg} kg · Drag car to rotate 360°
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-3">
          {notice && (
            <div className="px-3 py-2 bg-amber-500/95 text-slate-950 text-xs font-semibold rounded-lg">
              {notice}
            </div>
          )}
          <div className="px-3.5 py-2 bg-[#090b10]/90 border border-white/10 rounded-lg text-sm font-mono-num text-amber-400">
            {credits.toLocaleString()} CR
          </div>
          <button
            type="button"
            onClick={onTestDrive}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Race Now</span>
          </button>
        </div>
      </div>

      {/* Collapsible Bottom Showroom Dock (Zero Center Viewport Occlusion) */}
      <div className="flex flex-col items-center w-full">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="pointer-events-auto px-4 py-1.5 bg-[#090b10]/90 hover:bg-slate-800 border border-b-0 border-white/12 rounded-t-lg text-xs font-medium text-slate-300 flex items-center gap-1.5 cursor-pointer"
        >
          {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{collapsed ? 'Show Garage Controls' : 'Hide Controls'}</span>
        </button>

        {!collapsed && (
          <div className="pointer-events-auto w-full max-w-[940px] bg-[#090b10]/92 border border-white/12 rounded-xl p-4 space-y-3.5">
            {/* Dock Top Row: Category Tabs + Compact Performance Bars */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3">
              <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-white/10">
                {(
                  [
                    ['upgrades', 'Performance Upgrades'],
                    ['paint', 'Paint & Wheels'],
                    ['chassis', 'Car Chassis'],
                  ] as Array<[GarageTab, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      tab === id ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-4 text-xs">
                {(
                  [
                    ['Speed', specs.ratings.speed],
                    ['Accel', specs.ratings.acceleration],
                    ['Handling', specs.ratings.handling],
                    ['Wet Grip', specs.ratings.wetGrip],
                  ] as Array<[string, number]>
                ).map(([label, val]) => (
                  <div key={label} className="w-20 space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>{label}</span>
                      <span className="font-mono-num text-white">{val}</span>
                    </div>
                    <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-amber-400" style={{ width: `${val}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Tab Content */}
            {tab === 'chassis' && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {(Object.keys(CAR_PRESETS) as CarPresetId[]).map((cid) => {
                  const car = CAR_PRESETS[cid];
                  const isUnlocked = unlockedCars.includes(cid);
                  const isSelected = config.carPreset === cid;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => {
                        if (isUnlocked) {
                          onChangeConfig({ ...config, carPreset: cid });
                        } else {
                          const ok = onUnlockCar(cid, car.cost);
                          if (!ok) showNotice(`Need ${car.cost.toLocaleString()} CR to unlock ${car.name}`);
                        }
                      }}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-slate-800/90 border-amber-500'
                          : 'bg-slate-900/70 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-sm text-white truncate">{car.name}</span>
                        {isSelected && <Check className="w-4 h-4 text-amber-400 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{car.tagline}</p>
                      <div className="mt-2 text-xs font-mono-num">
                        {isUnlocked ? (
                          <span className="text-emerald-400">{isSelected ? 'Equipped' : 'Owned'}</span>
                        ) : (
                          <span className="text-amber-400">{car.cost.toLocaleString()} CR</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'paint' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-400">Body Paint</div>
                  <div className="flex flex-wrap gap-2">
                    {PAINT_SWATCHES.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        title={sw.name}
                        onClick={() => onChangeConfig({ ...config, paintColor: sw.hex })}
                        className={`w-8 h-8 rounded-lg border-2 cursor-pointer ${
                          config.paintColor === sw.hex ? 'border-white scale-110' : 'border-white/20'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-400">Paint Finish</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['metallic', 'matte', 'pearl'] as PaintFinish[]).map((fin) => (
                      <button
                        key={fin}
                        type="button"
                        onClick={() => onChangeConfig({ ...config, paintFinish: fin })}
                        className={`py-2 text-xs font-semibold rounded-lg border capitalize cursor-pointer ${
                          config.paintFinish === fin
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-slate-900 border-white/10 text-slate-300'
                        }`}
                      >
                        {fin}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-400">Alloy Rim Finish</div>
                  <div className="flex flex-wrap gap-2">
                    {RIM_SWATCHES.map((rm) => (
                      <button
                        key={rm.hex}
                        type="button"
                        title={rm.name}
                        onClick={() => onChangeConfig({ ...config, rimColor: rm.hex })}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                          config.rimColor === rm.hex
                            ? 'border-amber-500 bg-slate-800 text-white'
                            : 'border-white/10 bg-slate-900 text-slate-400'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-white/30"
                          style={{ backgroundColor: rm.hex }}
                        />
                        <span>{rm.name.split(' ')[0]}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'upgrades' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5">
                {UPGRADE_CATALOG.map((item) => {
                  const curLevel = config.upgrades[item.key];
                  const isMax = curLevel >= 3;
                  const nextCost = isMax ? 0 : item.costs[curLevel + 1];

                  return (
                    <div
                      key={item.key}
                      className="bg-slate-900/75 border border-white/10 rounded-lg p-3 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-white truncate">{item.name}</span>
                          <span className="text-[11px] font-mono-num text-amber-400">T{curLevel}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {item.tierNames[curLevel]}
                        </div>
                        {/* 3-stage bar */}
                        <div className="grid grid-cols-3 gap-1 mt-2">
                          {[1, 2, 3].map((lvl) => (
                            <div
                              key={lvl}
                              className={`h-1.5 rounded-sm ${
                                curLevel >= lvl ? 'bg-amber-400' : 'bg-slate-800'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isMax}
                        onClick={() => {
                          if (isMax) return;
                          const ok = onBuyUpgrade(item.key, curLevel + 1, nextCost);
                          if (!ok) showNotice(`Need ${nextCost.toLocaleString()} CR for ${item.name} T${curLevel + 1}`);
                        }}
                        className={`w-full py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          isMax
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 cursor-default'
                            : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        }`}
                      >
                        {isMax ? 'Maxed' : `Upgrade · ${nextCost.toLocaleString()} CR`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
