export interface Annotation {
  id: string;
  instance_id: number;
  label: string;
  start_time: number;
  end_time: number;
}

export interface VideoInfo {
  id: string;
  date: string;
  camera: string;
  clip_name: string;
  duration: number;
}

export type DetectionState = "idle" | "processing" | "done" | "error";

export interface DetectionStatus {
  status?: DetectionState;
  message?: string;
}

export type VideoGroupMap = Record<string, Record<string, VideoInfo[]>>;
