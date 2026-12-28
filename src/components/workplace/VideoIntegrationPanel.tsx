import { Video, VideoOff } from "lucide-react";

/** Reserves the video slot in the workspace. No video provider is connected to the backend yet. */
export function VideoIntegrationPanel() {
  return (
    <section className="rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_4px_0_#0A0A0A] overflow-hidden flex flex-col">
      <div className="px-5 py-3.5 border-b border-[#0A0A0A] flex flex-wrap items-center justify-between gap-2 bg-[#0A0A0A]/[0.02]">
        <div className="flex items-center gap-2">
          <Video className="w-4 h-4 text-[#00AEEF]" />
          <h2 className="font-serif text-lg font-bold">Video Session</h2>
        </div>
        <span className="px-2.5 py-0.5 rounded-pill border border-[#0A0A0A] bg-white text-[10px] font-bold uppercase">
          Not available yet
        </span>
      </div>

      <div className="bg-[#0A0A0A] text-white min-h-[200px] p-6 flex flex-col items-center justify-center text-center gap-4">
        <div className="w-14 h-14 rounded-full border border-white/25 bg-white/10 flex items-center justify-center">
          <VideoOff className="w-6 h-6 text-[#00AEEF]" />
        </div>
        <div className="space-y-1 max-w-sm">
          <p className="font-serif text-xl font-bold">Video calls are coming soon</p>
          <p className="text-xs text-white/70 leading-relaxed">
            Until then, use the workplace chat to talk through this task.
          </p>
        </div>
      </div>
    </section>
  );
}
