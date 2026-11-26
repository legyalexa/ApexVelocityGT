import React from 'react';
import { Home, RotateCcw, Trophy } from 'lucide-react';
import { formatLapTime } from '../services/api';
import { RacerStanding } from '../types/game';

interface RaceResultsModalProps {
  standings: RacerStanding[];
  bestLapMs: number | null;
  totalRaceMs: number;
  creditsEarned: number;
  onRestart: () => void;
  onOpenLeaderboard: () => void;
  onExitToTitle: () => void;
}

export const RaceResultsModal: React.FC<RaceResultsModalProps> = ({
  standings,
  bestLapMs,
  totalRaceMs,
  creditsEarned,
  onRestart,
  onOpenLeaderboard,
  onExitToTitle,
}) => {
  const playerRow = standings.find((s) => s.isPlayer);
  const pos = playerRow?.position ?? 1;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-2xl bg-[#0d1119] border border-white/15 rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <div className="text-xs font-semibold text-amber-400">Checkered Flag</div>
            <h2 className="font-display font-bold text-3xl text-white">
              {pos === 1 ? '1st Place Victory!' : `Finished P${pos}`}
            </h2>
          </div>

          <div className="text-right">
            <div className="text-xs text-slate-400">Prize Purse</div>
            <div className="font-display font-bold text-2xl font-mono-num text-amber-400">
              +{creditsEarned.toLocaleString()} CR
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-slate-900/75 border border-white/10 rounded-xl p-3.5">
            <div className="text-xs text-slate-400">Best Lap</div>
            <div className="font-mono-num font-bold text-xl text-emerald-400 mt-0.5">
              {formatLapTime(bestLapMs)}
            </div>
          </div>
          <div className="bg-slate-900/75 border border-white/10 rounded-xl p-3.5">
            <div className="text-xs text-slate-400">Total Race Time</div>
            <div className="font-mono-num font-bold text-xl text-white mt-0.5">
              {formatLapTime(totalRaceMs)}
            </div>
          </div>
        </div>

        {/* Race Standings Table */}
        <div className="border border-white/10 rounded-xl overflow-hidden bg-slate-950/60">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900/80 text-xs text-slate-400 border-b border-white/10">
              <tr>
                <th className="py-2.5 px-4 font-medium">Pos</th>
                <th className="py-2.5 px-4 font-medium">Driver</th>
                <th className="py-2.5 px-4 font-medium text-right">Best Lap</th>
                <th className="py-2.5 px-4 font-medium text-right">Gap / Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {standings.map((row) => (
                <tr key={row.id} className={row.isPlayer ? 'bg-amber-500/10' : ''}>
                  <td className="py-2.5 px-4 font-display font-bold tabular-nums text-amber-400">
                    P{row.position}
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-white">
                    {row.name} {row.isPlayer ? '(You)' : ''}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-num text-emerald-400">
                    {formatLapTime(row.bestLapMs)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-num text-slate-300">
                    {row.position === 1 ? formatLapTime(row.totalRaceMs) : `+${row.gapSeconds.toFixed(2)}s`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white rounded-lg flex items-center gap-2 cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-amber-400" />
            <span>View Leaderboards</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onExitToTitle}
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 border border-white/10 text-xs font-semibold text-white rounded-lg flex items-center gap-2 cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>Main Menu</span>
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm rounded-lg flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Race Again</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
