import { useEffect, useState } from "react";
import { ChevronRight, ChevronDown, Video, Calendar, Camera } from "lucide-react";
import type { VideoGroupMap, VideoInfo } from "../types";
import { findVideoLocationById } from "../utils/videos";

export function VideoSidebar({
  videosDb,
  selectedVideo,
  onSelectVideo
}: {
  videosDb: VideoGroupMap;
  selectedVideo: VideoInfo | null;
  onSelectVideo: (v: VideoInfo) => void;
}) {
  const [expandedDates, setExpandedDates] = useState<Record<string, boolean>>({});
  const [expandedCameras, setExpandedCameras] = useState<Record<string, boolean>>({});

  const toggleDate = (date: string) => {
    setExpandedDates(prev => ({ ...prev, [date]: !prev[date] }));
  };

  const toggleCamera = (camKey: string) => {
    setExpandedCameras(prev => ({ ...prev, [camKey]: !prev[camKey] }));
  };

  useEffect(() => {
    if (!selectedVideo) {
      return;
    }

    const location = findVideoLocationById(videosDb, selectedVideo.id);
    if (!location) {
      return;
    }

    const selectedCamKey = `${location.date}-${location.camera}`;

    setExpandedDates((prev) => ({ ...prev, [location.date]: true }));
    setExpandedCameras((prev) => ({ ...prev, [selectedCamKey]: true }));
  }, [selectedVideo, videosDb]);

  return (
    <div className="bg-gray-950 border-r border-gray-800 flex flex-col h-full shrink-0">
      <div className="p-4 border-b border-gray-800">
        <h1 className="text-xl font-semibold tracking-tight text-gray-100 flex items-center gap-2">
          <Video className="w-5 h-5 text-blue-500" />
          Stalker Studio
        </h1>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        {Object.keys(videosDb).length === 0 && (
          <div className="text-sm text-gray-500 text-center py-4">Loading videos...</div>
        )}
        {Object.entries(videosDb).map(([date, cameras]) => (
          <div key={date} className="mb-2">
            <button
              onClick={() => toggleDate(date)}
              className="w-full flex items-center gap-2 px-2 py-1.5 text-sm font-medium text-gray-300 hover:text-white hover:bg-gray-800 rounded-md transition-colors"
              aria-expanded={!!expandedDates[date]}
              aria-label={`Toggle date group ${date}`}
            >
              {expandedDates[date] ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              <Calendar className="w-4 h-4 text-gray-500" />
              {date}
            </button>
            {expandedDates[date] && (
              <div className="ml-4 pl-2 border-l border-gray-800 mt-1 space-y-1">
                {Object.entries(cameras).map(([camera, clips]) => {
                  const camKey = `${date}-${camera}`;
                  return (
                    <div key={camera}>
                      <button
                        onClick={() => toggleCamera(camKey)}
                        className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-gray-400 hover:text-white hover:bg-gray-800/50 rounded-md transition-colors"
                        aria-expanded={!!expandedCameras[camKey]}
                        aria-label={`Toggle camera group ${camera}`}
                      >
                        {expandedCameras[camKey] ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        <Camera className="w-3.5 h-3.5 text-gray-500" />
                        {camera}
                      </button>
                      {expandedCameras[camKey] && (
                        <div className="ml-4 mt-1 space-y-0.5">
                          {clips.map(clip => (
                            <button
                              key={clip.id}
                              onClick={() => onSelectVideo(clip)}
                              className={`w-full text-left px-3 py-1.5 text-xs rounded-md transition-colors truncate flex items-center gap-1.5 ${selectedVideo?.id === clip.id
                                ? "bg-blue-600/20 text-blue-400 font-medium"
                                : "text-gray-500 hover:text-gray-300 hover:bg-gray-800/40"
                                }`}
                            >
                              <Video className="w-3 h-3 shrink-0 opacity-70" />
                              <span className="truncate">{clip.clip_name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
