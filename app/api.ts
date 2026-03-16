import type { Annotation, DetectionStatus, VideoGroupMap } from "./types";

const API_BASE_URL = "http://localhost:8000/api";

async function requestJson<T>(path: string, init: RequestInit, fallbackMessage: string): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${path}`, init);
    if (!response.ok) {
        throw new Error(fallbackMessage);
    }

    return (await response.json()) as T;
}

export function getVideoStreamUrl(videoId: string): string {
    return `${API_BASE_URL}/videos/${videoId}/stream`;
}

export async function getVideos(): Promise<VideoGroupMap> {
    return requestJson<VideoGroupMap>("/videos", {}, "Failed to load videos");
}

export async function getAnnotations(videoId: string): Promise<Annotation[]> {
    return requestJson<Annotation[]>(`/videos/${videoId}/annotations`, {}, "Failed to load annotations");
}

export async function saveAnnotations(videoId: string, annotations: Annotation[]): Promise<Annotation[]> {
    return requestJson<Annotation[]>(
        `/videos/${videoId}/annotations`,
        {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(annotations),
        },
        "Failed to save annotations"
    );
}

export async function startDetection(videoId: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/videos/${videoId}/detect`, { method: "POST" });
    if (!response.ok) {
        throw new Error("Failed to start detection");
    }
}

export async function getDetectionStatus(videoId: string): Promise<DetectionStatus> {
    return requestJson<DetectionStatus>(
        `/videos/${videoId}/detect/status`,
        {},
        "Failed to check detection status"
    );
}
