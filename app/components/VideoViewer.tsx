import { useRef, useState, useEffect, useMemo } from "react";
import { TimelineTracker } from "./TimelineTracker";
import type { Annotation, VideoInfo } from "../types";
import { Play, Pause, Maximize, Minimize, Gauge, Check } from "lucide-react";
import { useNotifications } from "./Notifications";
import { Allotment } from "allotment";
import { getAnnotations, getDetectionStatus, getVideoStreamUrl, saveAnnotations, startDetection } from "../api";
import {
  DETECTION_MAX_ATTEMPTS,
  DETECTION_POLL_INTERVAL_MS,
  PLAYBACK_OVERLAY_HIDE_DELAY_MS,
  SAVE_ANNOTATIONS_DEBOUNCE_MS,
  TIMELINE_COLLAPSED_SPLIT_SIZES,
  TIMELINE_DEFAULT_SPLIT_SIZES,
} from "../constants";

const SPEED_RATES = [0.25, 0.5, 1, 2, 4, 8];

function sleep(delayMs: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, delayMs);
  });
}

export function VideoViewer({
  video,
  annotations,
  onAnnotationsChange
}: {
  video: VideoInfo;
  annotations: Annotation[];
  onAnnotationsChange: (a: Annotation[]) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isDetecting, setIsDetecting] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [isTimelineScrubbing, setIsTimelineScrubbing] = useState(false);
  const [isTimelineCollapsed, setIsTimelineCollapsed] = useState(false);
  const [playbackOverlay, setPlaybackOverlay] = useState<"play" | "pause" | null>(null);
  const saveDebounceRef = useRef<number | null>(null);
  const { notifySuccess, notifyError } = useNotifications();

  const videoSrc = getVideoStreamUrl(video.id);
  const isMpegClip = /\.mpe?g$/i.test(video.clip_name);
  const sourceType = isMpegClip ? "video/mpeg" : "video/mp4";
  const browserSupportsMpeg = useMemo(() => {
    if (typeof document === "undefined") return true;
    const probe = document.createElement("video");
    return probe.canPlayType("video/mpeg") !== "";
  }, []);

  // Fullscreen support listener
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  // Update time loop
  useEffect(() => {
    let animationFrameId: number;
    const updateTime = () => {
      if (videoRef.current) {
        setCurrentTime(videoRef.current.currentTime);
      }
      animationFrameId = requestAnimationFrame(updateTime);
    };
    if (isPlaying) {
      animationFrameId = requestAnimationFrame(updateTime);
    }
    return () => cancelAnimationFrame(animationFrameId);
  }, [isPlaying]);

  // Force video reload when src changes
  useEffect(() => {
    if (isMpegClip && !browserSupportsMpeg) {
      setPlaybackError("This browser does not support MPEG playback. Convert this clip to MP4 (H.264/AAC) to play it.");
      return;
    }
    setPlaybackError(null);
  }, [isMpegClip, browserSupportsMpeg, video.id]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.load();
      setIsPlaying(false);
      setCurrentTime(0);
    }
  }, [videoSrc]);

  useEffect(() => {
    if (!playbackOverlay) {
      return;
    }

    const timer = window.setTimeout(() => {
      setPlaybackOverlay(null);
    }, PLAYBACK_OVERLAY_HIDE_DELAY_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [playbackOverlay]);

  useEffect(() => {
    return () => {
      if (saveDebounceRef.current) {
        window.clearTimeout(saveDebounceRef.current);
      }
    };
  }, []);

  const handleAnnotationsEdited = (nextAnnotations: Annotation[]) => {
    onAnnotationsChange(nextAnnotations);

    if (saveDebounceRef.current) {
      window.clearTimeout(saveDebounceRef.current);
    }

    const targetVideoId = video.id;
    saveDebounceRef.current = window.setTimeout(async () => {
      try {
        await saveAnnotations(targetVideoId, nextAnnotations);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to save annotation edits.";
        notifyError(message, "Save Failed");
      }
    }, SAVE_ANNOTATIONS_DEBOUNCE_MS);
  };

  const toggleFullscreen = async () => {
    if (!rootRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await rootRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown fullscreen error";
      console.error(`Error attempting to enable fullscreen: ${message}`);
    }
  };

  const togglePlay = () => {
    if (playbackError) return;
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
        setIsPlaying(false);
      } else {
        videoRef.current.play().catch(e => {
          setPlaybackError("Playback failed to start for this clip.");
          console.error("Playback failed:", e);
        });
      }
    }
  };

  const handleTimeUpdate = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    if (!isPlaying) {
      setCurrentTime(e.currentTarget.currentTime);
    }
  };

  const setSpeed = (rate: number) => {
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
      setPlaybackRate(rate);
    }
  };

  const handleScrub = (time: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  // Poll backend detection status until completion/error/timeout to keep UX responsive.
  const pollDetectionCompletion = async (videoId: string): Promise<void> => {
    for (let attempt = 0; attempt < DETECTION_MAX_ATTEMPTS; attempt += 1) {
      await sleep(DETECTION_POLL_INTERVAL_MS);

      let statusData;
      try {
        statusData = await getDetectionStatus(videoId);
      } catch {
        continue;
      }

      if (statusData.status === "done") {
        return;
      }

      if (statusData.status === "error") {
        throw new Error(statusData.message || "Detection failed");
      }
    }

    throw new Error("Detection timed out. Try again and check backend logs.");
  };

  const requestDetection = async () => {
    setIsDetecting(true);
    try {
      await startDetection(video.id);
      await pollDetectionCompletion(video.id);

      const data = await getAnnotations(video.id);
      onAnnotationsChange(data);
      notifySuccess(`Detection complete for ${video.clip_name}.`, "Auto Detect Complete");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown detection error";
      notifyError(message, "Auto Detect Failed");
      console.error(err);
    } finally {
      setIsDetecting(false);
    }
  };

  const videoPane = (
    <div
      className="min-h-0 h-full w-full relative group bg-black"
      onMouseLeave={() => setShowSpeedMenu(false)}
    >
      <div className="absolute inset-0 flex items-center justify-center p-2">
        <video
          key={video.id}
          ref={videoRef}
          className="block h-auto w-auto max-h-full max-w-full object-contain"
          onTimeUpdate={handleTimeUpdate}
          onEnded={() => setIsPlaying(false)}
          onPlay={() => {
            setIsPlaying(true);
            setPlaybackOverlay("play");
          }}
          onPause={() => {
            setIsPlaying(false);
            setPlaybackOverlay("pause");
          }}
          onError={() => setPlaybackError("Video could not be loaded in this browser.")}
          onClick={() => {
            setShowSpeedMenu(false);
            togglePlay();
          }}
          preload="metadata"
          crossOrigin="anonymous"
        >
          <source src={videoSrc} type={sourceType} />
          Your browser does not support the video tag.
        </video>

        {playbackError && (
          <div className="absolute top-4 left-4 right-4 bg-red-500/90 text-white text-sm px-3 py-2 rounded-md shadow-lg">
            {playbackError}
          </div>
        )}
      </div>

      {playbackOverlay && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
          <div className="rounded-full bg-black/50 p-5 backdrop-blur-sm">
            {playbackOverlay === "play" ? (
              <Play className="h-12 w-12 text-white" fill="currentColor" />
            ) : (
              <Pause className="h-12 w-12 text-white" />
            )}
          </div>
        </div>
      )}

      <div
        className={`absolute bottom-0 inset-x-0 p-4 bg-linear-to-t from-black/80 to-transparent transition-opacity flex items-center justify-between ${showSpeedMenu || isTimelineScrubbing ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
      >
        <div className="flex items-center gap-4">
          <button onClick={togglePlay} className="text-white hover:text-blue-400 transition-colors" aria-label={isPlaying ? "Pause playback" : "Start playback"}>
            {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6" fill="currentColor" />}
          </button>
          <span className="text-gray-300 font-mono text-sm">
            {currentTime.toFixed(2)}s / {video.duration.toFixed(2)}s
          </span>
        </div>

        <div className="flex items-center gap-6">
          <div className="relative flex items-center justify-center">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowSpeedMenu(!showSpeedMenu);
              }}
              className="text-white hover:text-blue-400 transition-colors tooltip"
              title="Playback settings"
              aria-expanded={showSpeedMenu}
              aria-label="Toggle playback speed menu"
            >
              <Gauge className={`w-5 h-5 ${showSpeedMenu ? "text-blue-400" : ""} transition-colors`} />
            </button>

            {showSpeedMenu && (
              <div className="absolute bottom-10 right-0 w-48 bg-gray-900/95 border border-gray-700/50 rounded-xl shadow-2xl backdrop-blur-xl overflow-hidden z-50 animate-in fade-in slide-in-from-bottom-2">
                <div className="px-4 py-3 border-b border-gray-800/80 text-gray-400 text-xs font-semibold uppercase tracking-wider flex justify-between items-center bg-gray-900/50">
                  Playback Speed
                </div>
                <div className="py-1 max-h-64 overflow-y-auto custom-scrollbar">
                  {SPEED_RATES.map((rate) => (
                    <button
                      key={rate}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSpeed(rate);
                        setShowSpeedMenu(false);
                      }}
                      className="w-full text-left px-4 py-2 hover:bg-gray-800 text-gray-200 transition-colors flex items-center justify-between group text-sm"
                    >
                      <span className={playbackRate === rate ? "font-medium text-white" : ""}>
                        {rate === 1 ? "Normal" : `${rate}x`}
                      </span>
                      {playbackRate === rate && <Check className="w-4 h-4 text-blue-500" />}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={toggleFullscreen}
            className="text-white hover:text-blue-400 transition-colors ml-1"
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          >
            {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div ref={rootRef} className="h-full bg-black relative">
      {isFullscreen ? (
        videoPane
      ) : (
        <Allotment
          key={isTimelineCollapsed ? "timeline-collapsed" : "timeline-expanded"}
          vertical
          className="h-full"
          defaultSizes={isTimelineCollapsed ? [...TIMELINE_COLLAPSED_SPLIT_SIZES] : [...TIMELINE_DEFAULT_SPLIT_SIZES]}
        >
          <Allotment.Pane minSize={220}>{videoPane}</Allotment.Pane>
          <Allotment.Pane minSize={isTimelineCollapsed ? 44 : 160} preferredSize={isTimelineCollapsed ? 44 : 240}>
            <div className="bg-gray-950 flex h-full flex-col shrink-0 border-t border-gray-800">
              <TimelineTracker
                video={video}
                currentTime={currentTime}
                annotations={annotations}
                onScrub={handleScrub}
                onAnnotationsChange={handleAnnotationsEdited}
                onAutoDetect={requestDetection}
                isDetecting={isDetecting}
                onScrubbingChange={setIsTimelineScrubbing}
                isCollapsed={isTimelineCollapsed}
                onToggleCollapse={() => setIsTimelineCollapsed((prev) => !prev)}
              />
            </div>
          </Allotment.Pane>
        </Allotment>
      )}
    </div>
  );
}
