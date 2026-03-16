import { ANNOTATION_DEFAULT_WINDOW_SECONDS } from "../constants";
import type { Annotation } from "../types";

export function calculateTimeFromClientX(clientX: number, rect: DOMRect, duration: number): number {
    if (rect.width <= 0 || duration <= 0) {
        return 0;
    }

    const offsetX = Math.max(0, Math.min(clientX - rect.left, rect.width));
    return (offsetX / rect.width) * duration;
}

export function createAnnotationAtTime(
    currentTime: number,
    videoDuration: number,
    nextInstanceId: number
): Annotation {
    return {
        id: globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10),
        instance_id: nextInstanceId,
        label: "Person",
        start_time: Math.max(0, currentTime - ANNOTATION_DEFAULT_WINDOW_SECONDS),
        end_time: Math.min(videoDuration, currentTime + ANNOTATION_DEFAULT_WINDOW_SECONDS),
    };
}

export function groupAnnotationsByTrack(annotations: Annotation[]): Map<number, Annotation[]> {
    const grouped = new Map<number, Annotation[]>();

    for (const annotation of annotations) {
        const existing = grouped.get(annotation.instance_id);
        if (existing) {
            existing.push(annotation);
            continue;
        }

        grouped.set(annotation.instance_id, [annotation]);
    }

    return grouped;
}
