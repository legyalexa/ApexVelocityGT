import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Download, FolderArchive } from 'lucide-react';

interface DesktopDownloadModalProps {
  onClose: () => void;
}

export const DesktopDownloadModal: React.FC<DesktopDownloadModalProps> = ({ onClose }) => {
  const [downloading, setDownloading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleDownload = async () => {
    setDownloading(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/download-desktop-bundle');
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ApexVelocityGT-Windows.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusMsg('Download complete! Extract ApexVelocityGT-Windows.zip and double-click ApexVelocityGT.exe to play.');
    } catch {
      setStatusMsg('Unable to download package. Make sure the server is running.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-xl bg-[#0d1119] border border-white/15 rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <FolderArchive className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="font-display font-bold text-xl text-white">Download Windows Game (.EXE)</h2>
              <p className="text-xs text-slate-400">Self-contained standalone executable for instant offline play</p>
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

        <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
          <p>
            Download <strong>ApexVelocityGT-Windows.zip</strong>, extract the folder anywhere on Windows 10 or 11, and
            double-click <strong>ApexVelocityGT.exe</strong> to launch the full 3D racing game directly in its own
            native desktop window.
          </p>

          <div className="bg-slate-900/80 border border-white/10 rounded-xl p-4 space-y-2 text-xs text-slate-300">
            <div className="flex items-center gap-2 text-emerald-400 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Zero Dependencies Required</span>
            </div>
            <p className="text-slate-400">
              All 3D cars, tracks, textures, realistic physics, AI opponents, dynamic weather, garage upgrades, and
              audio are compiled directly inside <code>ApexVelocityGT.exe</code>. No Node.js, browser, or installer
              needed.
            </p>
          </div>
        </div>

        {statusMsg && (
          <div className="px-4 py-3 bg-emerald-950/60 border border-emerald-500/35 rounded-lg text-xs text-emerald-200">
            {statusMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="px-5 py-3 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-display font-bold text-sm rounded-lg flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{downloading ? 'Building EXE Package...' : 'Download Game ZIP (EXE Inside)'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
