import React, { useState } from 'react';
import { ArrowLeft, Globe, Play, Plus, RefreshCw, Users } from 'lucide-react';
import { TRACKS } from '../game/constants';
import { MultiplayerRoom, TrackId, WeatherType } from '../types/game';

interface MultiplayerModalProps {
  connected: boolean;
  clientId: string | null;
  driverName: string;
  rooms: MultiplayerRoom[];
  currentRoom: MultiplayerRoom | null;
  errorMsg: string | null;
  onRefreshRooms: () => void;
  onCreateRoom: (roomName: string, trackId: TrackId, weather: WeatherType, laps: number) => void;
  onJoinRoom: (roomId: string) => void;
  onLeaveRoom: () => void;
  onToggleReady: (ready: boolean) => void;
  onStartRace: () => void;
  onClose: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  connected,
  clientId,
  driverName,
  rooms,
  currentRoom,
  errorMsg,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onToggleReady,
  onStartRace,
  onClose,
}) => {
  const [roomName, setRoomName] = useState(`${driverName}'s GP`);
  const [trackId, setTrackId] = useState<TrackId>('alpine');
  const [weather, setWeather] = useState<WeatherType>('clear');
  const [laps, setLaps] = useState(3);
  const [joinCode, setJoinCode] = useState('');

  const meInRoom = currentRoom?.players.find((p) => p.id === clientId);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-4xl bg-[#0d1119] border border-white/15 rounded-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <Globe className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="font-display font-bold text-xl text-white">Online Multiplayer</h2>
              <p className="text-xs text-slate-400">
                {connected ? 'Connected to Race Relay Server' : 'Connecting to Race Relay Server...'} · Driver: {driverName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (currentRoom) onLeaveRoom();
              onClose();
            }}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
        </div>

        {errorMsg && (
          <div className="px-4 py-2.5 bg-red-950/70 border border-red-500/40 rounded-lg text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        {!currentRoom ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Create Room Panel */}
            <div className="bg-slate-900/70 border border-white/10 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Plus className="w-4 h-4 text-amber-400" />
                <span>Host New Race Lobby</span>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Lobby Name</label>
                <input
                  type="text"
                  maxLength={28}
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-white/15 rounded-lg text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400">Circuit</label>
                  <select
                    value={trackId}
                    onChange={(e) => setTrackId(e.target.value as TrackId)}
                    className="w-full px-3 py-2 bg-slate-950 border border-white/15 rounded-lg text-sm text-white"
                  >
                    {(Object.keys(TRACKS) as TrackId[]).map((tid) => (
                      <option key={tid} value={tid}>
                        {TRACKS[tid].name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400">Weather</label>
                  <select
                    value={weather}
                    onChange={(e) => setWeather(e.target.value as WeatherType)}
                    className="w-full px-3 py-2 bg-slate-950 border border-white/15 rounded-lg text-sm text-white"
                  >
                    <option value="clear">Clear</option>
                    <option value="fog">Dense Fog</option>
                    <option value="rain">Heavy Rain</option>
                    <option value="storm">Thunderstorm</option>
                    <option value="dynamic">Dynamic Cycle</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Race Laps: {laps}</label>
                <input
                  type="range"
                  min={1}
                  max={6}
                  value={laps}
                  onChange={(e) => setLaps(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
              </div>

              <button
                type="button"
                disabled={!connected}
                onClick={() => onCreateRoom(roomName, trackId, weather, laps)}
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-display font-bold text-sm rounded-lg cursor-pointer"
              >
                Create Room
              </button>
            </div>

            {/* Join Room Panel */}
            <div className="bg-slate-900/70 border border-white/10 rounded-xl p-5 space-y-4 flex flex-col">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Users className="w-4 h-4 text-cyan-400" />
                  <span>Active Public Rooms</span>
                </div>
                <button
                  type="button"
                  onClick={onRefreshRooms}
                  className="p-1.5 text-slate-400 hover:text-white rounded-md cursor-pointer"
                  title="Refresh room list"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Enter Room Code (e.g. A7K2P)"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  className="flex-1 px-3 py-2 bg-slate-950 border border-white/15 rounded-lg text-sm text-white uppercase font-mono-num"
                />
                <button
                  type="button"
                  disabled={!connected || !joinCode.trim()}
                  onClick={() => onJoinRoom(joinCode)}
                  className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold text-xs rounded-lg cursor-pointer"
                >
                  Join Code
                </button>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto min-h-[180px]">
                {rooms.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500 py-10">
                    No open lobbies yet. Host one or share a room code with friends.
                  </div>
                ) : (
                  rooms.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 p-3 bg-slate-950/75 border border-white/10 rounded-lg"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {r.name} <span className="text-xs font-mono-num text-cyan-400 ml-1">#{r.id}</span>
                        </div>
                        <div className="text-xs text-slate-400">
                          {TRACKS[r.trackId].name} · {r.weather} · {r.laps} laps
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJoinRoom(r.id)}
                        className="px-3.5 py-1.5 bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-xs font-semibold text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Join ({r.players.length}/{r.maxPlayers})
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Waiting Room */
          <div className="bg-slate-900/70 border border-white/10 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3">
              <div>
                <div className="text-lg font-display font-bold text-white">
                  {currentRoom.name}{' '}
                  <span className="ml-2 text-sm font-mono-num text-cyan-400">Code: {currentRoom.id}</span>
                </div>
                <div className="text-xs text-slate-400">
                  {TRACKS[currentRoom.trackId].name} · Weather: {currentRoom.weather} · {currentRoom.laps} Laps
                </div>
              </div>

              <button
                type="button"
                onClick={onLeaveRoom}
                className="px-3.5 py-2 bg-slate-800 hover:bg-red-900/70 text-xs font-semibold text-white rounded-lg cursor-pointer"
              >
                Leave Lobby
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {currentRoom.players.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-4 py-3 bg-slate-950/80 border border-white/10 rounded-lg"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {p.name} {p.isHost ? '(Host)' : ''}
                    </div>
                    <div className="text-xs text-slate-400">
                      {p.id === clientId ? 'You' : 'Connected Driver'}
                    </div>
                  </div>
                  <div
                    className={`text-xs font-semibold ${
                      p.ready ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {p.ready ? 'Ready' : 'Not Ready'}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              {meInRoom && !meInRoom.isHost && (
                <button
                  type="button"
                  onClick={() => onToggleReady(!meInRoom.ready)}
                  className={`px-5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer ${
                    meInRoom.ready
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 hover:bg-slate-700 text-white'
                  }`}
                >
                  {meInRoom.ready ? 'Ready for Grid' : 'Mark Ready'}
                </button>
              )}

              {meInRoom?.isHost && (
                <button
                  type="button"
                  onClick={onStartRace}
                  className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm rounded-lg flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Launch Multiplayer Race</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
