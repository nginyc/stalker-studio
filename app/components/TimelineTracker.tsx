import { useEffect, useMemo, useRef, useState } from "react";
import type { VideoInfo, Annotation } from "../types";
import { ChevronDown, ChevronUp, Plus, ScanSearch, Trash2 } from "lucide-react";
import { useNotifications } from "./Notifications";
import { MIN_ANNOTATION_DURATION_SECONDS } from "../constants";
import {
  calculateTimeFromClientX,
  createAnnotationAtTime,
  groupAnnotationsByTrack,
} from "../utils/timeline";

export function TimelineTracker({
  video,
  currentTime,
  annotations,
  onScrub,
  onAnnotationsChange,
  onAutoDetect,
  isDetecting,
  onScrubbingChange,
  isCollapsed,
  onToggleCollapse,
}: {
  video: VideoInfo;
  currentTime: number;
  annotations: Annotation[];
  onScrub: (time: number) => void;
  onAnnotationsChange: (a: Annotation[]) => void;
  onAutoDetect: () => void;
  isDetecting: boolean;
  onScrubbingChange?: (isScrubbing: boolean) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const timelineRef = useRef<HTMLDivElement>(null);
  const [isDraggingPlayhead, setIsDraggingPlayhead] = useState(false);
  const [draggingHandle, setDraggingHandle] = useState<{ id: string, type: "start" | "end" } | null>(null);
  const { notifyWarning } = useNotifications();

  const trackMap = useMemo(() => groupAnnotationsByTrack(annotations), [annotations]);
  const tracks = useMemo(
    () => Array.from(trackMap.keys()).sort((a, b) => a - b),
    [trackMap]
  );

  const calculateTimeFromX = (e: React.MouseEvent | MouseEvent) => {
    if (!timelineRef.current) {
      return 0;
    }

    const rect = timelineRef.current.getBoundingClientRect();
    return calculateTimeFromClientX(e.clientX, rect, video.duration);
  };

  const handlePointerDown = (e: React.MouseEvent) => {
    e.preventDefault();
    // Only drag playhead if we didn't click a handle (which stops propagation)
    setIsDraggingPlayhead(true);
    onScrub(calculateTimeFromX(e));
  };

  useEffect(() => {
    onScrubbingChange?.(isDraggingPlayhead || !!draggingHandle);
  }, [isDraggingPlayhead, draggingHandle, onScrubbingChange]);

  useEffect(() => {
    // We attach global listeners only during drag so users can keep dragging outside the timeline bounds.
    const handleGlobalMouseMove = (e: MouseEvent) => {
      const time = calculateTimeFromX(e);
      if (isDraggingPlayhead) {
        onScrub(time);
      } else if (draggingHandle) {
        const newAnns = annotations.map(ann => {
          if (ann.id === draggingHandle.id) {
            return {
              ...ann,
              start_time: draggingHandle.type === "start" ? Math.min(time, ann.end_time - MIN_ANNOTATION_DURATION_SECONDS) : ann.start_time,
              end_time: draggingHandle.type === "end" ? Math.max(time, ann.start_time + MIN_ANNOTATION_DURATION_SECONDS) : ann.end_time
            };
          }
          return ann;
        });
        onScrub(time);
        onAnnotationsChange(newAnns);
      }
    };
    const handleGlobalMouseUp = () => {
      setIsDraggingPlayhead(false);
      setDraggingHandle(null);
    };

    if (isDraggingPlayhead || draggingHandle) {
      window.addEventListener("mousemove", handleGlobalMouseMove);
      window.addEventListener("mouseup", handleGlobalMouseUp);
    }
    return () => {
      window.removeEventListener("mousemove", handleGlobalMouseMove);
      window.removeEventListener("mouseup", handleGlobalMouseUp);
    };
  }, [isDraggingPlayhead, draggingHandle, video.duration, onScrub, annotations, onAnnotationsChange]);

  const addAnnotation = () => {
    const nextInstanceId = tracks.length > 0 ? Math.max(...tracks) + 1 : 1;
    const newAnn: Annotation = createAnnotationAtTime(currentTime, video.duration, nextInstanceId);
    onAnnotationsChange([...annotations, newAnn]);
  };

  const deleteTrack = (trackId: number) => {
    const removed = annotations.filter((a) => a.instance_id === trackId);
    if (removed.length === 0) {
      return;
    }

    const remaining = annotations.filter((a) => a.instance_id !== trackId);
    onAnnotationsChange(remaining);

    notifyWarning(`Removed track ID ${trackId}.`, "Track Deleted", {
      label: "Undo",
      onClick: () => {
        onAnnotationsChange([...remaining, ...removed]);
      },
    });
  };

  return (
    <div className="flex flex-col h-full select-none">
      <div className="flex items-center justify-between px-4 py-2 bg-gray-900 border-b border-gray-800 shrink-0">
        <h3 className="text-sm font-medium text-gray-300">Timeline</h3>
        <div className="flex items-center gap-2">
          <button
            onClick={onAutoDetect}
            disabled={isDetecting}
            className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium bg-gray-800 hover:bg-gray-700 disabled:opacity-60 disabled:cursor-not-allowed text-gray-200 rounded transition-colors"
            aria-label="Run auto-detection"
          >
            <ScanSearch className="w-3.5 h-3.5" />
            {isDetecting ? "Detecting..." : "Auto Detect"}
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            className="flex items-center px-2 py-1 text-xs font-medium bg-gray-800 hover:bg-gray-700 text-gray-200 rounded transition-colors"
            aria-label={isCollapsed ? "Expand timeline tracker" : "Collapse timeline tracker"}
            title={isCollapsed ? "Expand timeline" : "Collapse timeline"}
            aria-expanded={!isCollapsed}
          >
            {isCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {!isCollapsed && <div className="flex flex-col flex-1 overflow-hidden">
        {/* Header/Ruler Row */}
        <div className="flex h-8 border-b border-gray-800/50 shrink-0 bg-gray-900 relative z-30">
          <div className="w-36 shrink-0 border-r border-gray-800" />
          <div
            className="flex-1 relative text-[10px] text-gray-500 font-mono flex items-end cursor-text overflow-visible"
            ref={timelineRef}
            onMouseDown={handlePointerDown}
          >
            {Array.from({ length: Math.ceil(video.duration) }).map((_, i) => (
              i % 5 === 0 && (
                <div key={i} className="absolute border-l border-gray-700/80 pl-1 h-3 bottom-1 leading-none" style={{ left: `${(i / video.duration) * 100}%` }}>
                  {i}s
                </div>
              )
            ))}
          </div>
        </div>

        {/* Scrollable Tracks Body */}
        <div className="flex-1 overflow-y-auto relative bg-gray-950 pb-8">
          {/* Universal Playhead Overlay (spanning full height of tracks area) */}
          <div className="absolute top-0 bottom-0 left-36 right-0 pointer-events-none z-20">
            <div
              className="absolute top-0 bottom-0 w-px bg-red-500 flex flex-col items-center"
              style={{ left: `${(currentTime / video.duration) * 100}%` }}
            >
              <button
                type="button"
                className="pointer-events-auto w-3 h-3 rounded-full bg-red-500 -ml-1.5 -mt-1.5 cursor-ew-resize"
                onMouseDown={handlePointerDown}
                aria-label="Drag playhead"
              />
            </div>
          </div>

          {/* Render unified rows */}
          <div className="relative">
            {tracks.map(trackId => {
              const trackAnns = trackMap.get(trackId) ?? [];
              const label = trackAnns[0]?.label || "Unknown";

              return (
                <div key={trackId} className="flex h-10 border-b border-gray-800/30 group">
                  {/* Left Label sidebar cell */}
                  <div className="w-36 shrink-0 border-r border-gray-800 bg-gray-900 flex items-center justify-between px-3 text-gray-400 group-hover:bg-gray-800/50 z-10">
                    <span className="text-xs font-medium capitalize truncate" title={`ID ${trackId}: ${label}`}>
                      ID {trackId}: {label}
                    </span>
                    <button onClick={() => deleteTrack(trackId)} className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 transition-opacity" aria-label={`Delete track ${trackId}`}>
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Right Track Timeline cell */}
                  <div className="flex-1 relative hover:bg-white/2 cursor-text" onMouseDown={handlePointerDown}>

                    {trackAnns.map(ann => {
                      const left = (ann.start_time / video.duration) * 100;
                      const width = ((ann.end_time - ann.start_time) / video.duration) * 100;
                      return (
                        <div
                          key={ann.id}
                          className="absolute h-8 top-1 bg-blue-500/30 border border-blue-500/80 rounded pointer-events-auto flex items-center justify-between transition-colors hover:bg-blue-500/40"
                          style={{ left: `${left}%`, width: `${width}%` }}
                        >
                          <div
                            className="w-2 h-full cursor-ew-resize opacity-0 hover:opacity-100 bg-blue-400/50 hover:bg-blue-400 rounded-l transition-opacity"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setDraggingHandle({ id: ann.id, type: "start" });
                              onScrub(ann.start_time);
                            }}
                          />
                          <span className="text-[10px] text-blue-200 font-medium px-1 truncate pointer-events-none">
                            {ann.label}
                          </span>
                          <div
                            className="w-2 h-full cursor-ew-resize opacity-0 hover:opacity-100 bg-blue-400/50 hover:bg-blue-400 rounded-r transition-opacity"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setDraggingHandle({ id: ann.id, type: "end" });
                              onScrub(ann.end_time);
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <div className="flex h-10 border-b border-gray-800/30">
              <button
                type="button"
                onClick={addAnnotation}
                className="w-36 shrink-0 border-r border-gray-800 bg-gray-900/70 hover:bg-gray-800/70 px-3 text-left text-xs text-gray-500 italic transition-colors flex items-center gap-1.5"
                aria-label="Add new track"
              >
                <Plus className="w-3.5 h-3.5" />
                New...
              </button>
              <div className="flex-1 flex items-center px-2">
                <div className="w-full h-7 rounded-sm border-gray-700/70 bg-gray-900/20 flex items-center px-2 text-[11px] text-gray-600">

                </div>
              </div>
            </div>
          </div>
        </div>
      </div>}
    </div>
  );
}
