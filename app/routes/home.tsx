import type { Route } from "./+types/home";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Video } from "lucide-react";
import { useSearchParams } from "react-router";
import { VideoSidebar, VideoViewer, useNotifications } from "../components";
import type { Annotation, VideoGroupMap, VideoInfo } from "../types";
import { Allotment } from "allotment";
import { getAnnotations, getVideos } from "../api";
import { findVideoById } from "../utils/videos";

export function meta({ }: Route.MetaArgs) {
  return [
    { title: "Stalker Studio" },
    { name: "description", content: "Object tracking viewer and annotator." },
  ];
}

export default function Home() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [videosDb, setVideosDb] = useState<VideoGroupMap>({});
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [videosLoadError, setVideosLoadError] = useState<string | null>(null);
  const [annotationsLoadError, setAnnotationsLoadError] = useState<string | null>(null);
  const { notifyError } = useNotifications();

  const selectedVideoId = searchParams.get("video");
  const selectedVideo = useMemo<VideoInfo | null>(() => {
    if (!selectedVideoId) {
      return null;
    }

    return findVideoById(videosDb, selectedVideoId);
  }, [selectedVideoId, videosDb]);

  useEffect(() => {
    console.error("This is a test error to verify error handling and notifications.");
    let isCancelled = false;

    const loadVideos = async () => {
      try {
        const data = await getVideos();
        if (isCancelled) {
          return;
        }
        setVideosDb(data);
        setVideosLoadError(null);
      } catch (err) {
        if (isCancelled) {
          return;
        }
        const message = err instanceof Error ? err.message : "Failed to load videos.";
        setVideosLoadError(message);
        notifyError(message, "Video Load Failed");
      }
    };

    loadVideos();

    return () => {
      isCancelled = true;
    };
  }, [notifyError]);

  useEffect(() => {
    if (!selectedVideo) {
      setAnnotations([]);
      setAnnotationsLoadError(null);
      return;
    }

    let isCancelled = false;

    const loadAnnotations = async () => {
      try {
        const data = await getAnnotations(selectedVideo.id);
        if (isCancelled) {
          return;
        }

        setAnnotations(data);
        setAnnotationsLoadError(null);
      } catch (err) {
        if (isCancelled) {
          return;
        }

        const message = err instanceof Error ? err.message : "Failed to load annotations.";
        setAnnotationsLoadError(message);
        notifyError(message, "Annotation Load Failed");
      }
    };

    loadAnnotations();

    return () => {
      isCancelled = true;
    };
  }, [selectedVideo, notifyError]);

  const handleSelectVideo = (video: VideoInfo) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("video", video.id);
    setSearchParams(nextParams);
  };

  const mainContent = (
    <main className="flex h-full min-w-0 flex-col overflow-hidden bg-gray-900 relative">
      {(videosLoadError || annotationsLoadError) && (
        <div className="absolute left-3 right-3 top-3 z-30 rounded-md border border-rose-400/50 bg-rose-500/20 px-3 py-2 text-sm text-rose-100 backdrop-blur-sm">
          {videosLoadError || annotationsLoadError}
        </div>
      )}
      {selectedVideo ? (
        <VideoViewer
          video={selectedVideo}
          annotations={annotations}
          onAnnotationsChange={setAnnotations}
        />
      ) : (
        <div className="flex flex-col items-center justify-center h-full text-gray-500">
          <div className="text-6xl mb-4 opacity-50">📂</div>
          <h2 className="text-xl font-medium">Select a video to begin</h2>
          <p className="text-sm mt-2">Choose a clip from the sidebar to view and annotate.</p>
        </div>
      )}
    </main>
  );

  return (
    <div className="h-dvh bg-gray-950 text-gray-100 overflow-hidden">
      {isSidebarCollapsed ? (
        <div className="h-full flex">
          <div className="w-14 border-r border-gray-800 bg-gray-950 flex flex-col items-center py-3 gap-3">
            <button
              onClick={() => setIsSidebarCollapsed(false)}
              className="rounded-md p-2 text-gray-300 hover:text-white hover:bg-gray-800 transition-colors"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <div className="rounded-md border border-gray-800 bg-gray-900/60 p-2 text-gray-400">
              <Video className="w-4 h-4" />
            </div>
          </div>
          <div className="flex-1 min-w-0">{mainContent}</div>
        </div>
      ) : (
        <Allotment className="h-full">
          <Allotment.Pane minSize={200} preferredSize={400}>
            <div className="h-full relative">
              <VideoSidebar
                videosDb={videosDb}
                selectedVideo={selectedVideo}
                onSelectVideo={handleSelectVideo}
              />
              <button
                onClick={() => setIsSidebarCollapsed(true)}
                className="absolute top-3 right-3 z-20 rounded-md border border-gray-700 bg-gray-900/90 p-1.5 text-gray-300 hover:text-white hover:bg-gray-800 transition-colors"
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </Allotment.Pane>
          <Allotment.Pane minSize={400}>{mainContent}</Allotment.Pane>
        </Allotment>
      )}
    </div>
  );
}
