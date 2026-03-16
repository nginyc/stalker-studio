import type { VideoGroupMap, VideoInfo } from "../types";

export function findVideoById(videosDb: VideoGroupMap, selectedVideoId: string): VideoInfo | null {
    for (const cameras of Object.values(videosDb)) {
        for (const clips of Object.values(cameras)) {
            const found = clips.find((clip) => clip.id === selectedVideoId);
            if (found) {
                return found;
            }
        }
    }

    return null;
}

export function findVideoLocationById(
    videosDb: VideoGroupMap,
    selectedVideoId: string
): { date: string; camera: string } | null {
    for (const [date, cameras] of Object.entries(videosDb)) {
        for (const [camera, clips] of Object.entries(cameras)) {
            if (clips.some((clip) => clip.id === selectedVideoId)) {
                return { date, camera };
            }
        }
    }

    return null;
}
