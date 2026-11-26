import React, { useEffect, useState } from 'react';
import { ArrowLeft, Trophy } from 'lucide-react';
import { TRACKS } from '../game/constants';
import { fetchLeaderboards, formatLapTime } from '../services/api';
import { ActiveWeather, LeaderboardEntry, TrackId } from '../types/game';

interface LeaderboardModalProps {
  initialTrack?: TrackId;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  initialTrack = 'alpine',
  onClose,
}) => {
  const [trackFilter, setTrackFilter] = useState<TrackId | 'all'>(initialTrack);
  const [weatherFilter, setWeatherFilter] = useState<ActiveWeather | 'all'>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchLeaderboards(trackFilter, weatherFilter).then((data) => {
      if (active) {
        setEntries(data);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [trackFilter, weatherFilter]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-4xl bg-[#0d1119] border border-white/15 rounded-2xl p-6 space-y-5 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <Trophy className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display font-bold text-xl text-white">Championship Leaderboards</h2>
              <p className="text-xs text-slate-400">Fastest verified lap times across circuits and weather conditions</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() => setTrackFilter('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                trackFilter === 'all' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              All Tracks
            </button>
            {(Object.keys(TRACKS) as TrackId[]).map((tid) => (
              <button
                key={tid}
                type="button"
                onClick={() => setTrackFilter(tid)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  trackFilter === tid ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                {TRACKS[tid].name.split(' ')[0]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-white/10">
            {(['all', 'clear', 'fog', 'rain', 'storm'] as Array<ActiveWeather | 'all'>).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setWeatherFilter(w)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                  weatherFilter === w ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-y-auto border border-white/10 rounded-xl bg-slate-950/60">
          {loading ? (
            <div className="py-16 text-center text-sm text-slate-400">Loading standings...</div>
          ) : entries.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-400">
              No records match this filter yet. Set a lap time to claim #1.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-slate-900/90 text-xs text-slate-400 border-b border-white/10">
                <tr>
                  <th className="py-3 px-4 font-medium">Rank</th>
                  <th className="py-3 px-4 font-medium">Driver</th>
                  <th className="py-3 px-4 font-medium">Circuit</th>
                  <th className="py-3 px-4 font-medium">Car · PI</th>
                  <th className="py-3 px-4 font-medium">Weather</th>
                  <th className="py-3 px-4 font-medium text-right">Best Lap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {entries.map((entry, idx) => (
                  <tr key={entry.id} className="hover:bg-white/5">
                    <td className="py-3 px-4 font-display font-bold tabular-nums text-amber-400">
                      #{idx + 1}
                    </td>
                    <td className="py-3 px-4 font-semibold text-white">{entry.driverName}</td>
                    <td className="py-3 px-4 text-slate-300">{TRACKS[entry.trackId]?.name || entry.trackId}</td>
                    <td className="py-3 px-4 text-slate-300 tabular-nums">
                      {entry.carName} · {entry.performanceIndex}
                    </td>
                    <td className="py-3 px-4 text-slate-300 capitalize">{entry.weather}</td>
                    <td className="py-3 px-4 text-right font-mono-num text-emerald-400 font-semibold">
                      {formatLapTime(entry.bestLapMs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
