import uuid
from typing import Any, Callable, Dict, Iterable, List
import cv2

from models import Annotation

YOLO_MODEL_PATH = 'models/yolo11n.pt'

def run_yolo_task(
    video_id: str,
    video_path: str,
    annotations_db: Dict[str, List[Annotation]],
    detection_status_db: Dict[str, Dict[str, str]],
    persist_annotations_for_video: Callable[[str], None],
) -> None:
    # Runs YOLO on video and populates annotations array.
    from ultralytics import YOLO

    try:
        model = YOLO(YOLO_MODEL_PATH)

        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            detection_status_db[video_id] = {
                "status": "error",
                "message": "Could not open video file for detection",
            }
            return

        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0)
        if fps <= 0:
            fps = 30.0

        frame_idx = 0
        raw_results = model.track(source=video_path, stream=True, classes=[0], tracker="bytetrack.yaml", verbose=False) # type: ignore
        results: Iterable[Any] = raw_results

        video_annotations: List[Annotation] = []

        for result in results:
            timestamp = frame_idx / fps
            boxes = getattr(result, "boxes", None)
            is_track = bool(getattr(boxes, "is_track", False)) if boxes is not None else False
            if boxes is not None and is_track:
                for box in boxes:
                    box_id = getattr(box, "id", None)
                    if box_id is None:
                        continue

                    track_id = int(box_id[0].item())

                    annotation = Annotation(
                        id=str(uuid.uuid4()),
                        instance_id=track_id,
                        label="Person",
                        start_time=timestamp,
                        end_time=timestamp + (1 / fps),
                    )
                    video_annotations.append(annotation)
            frame_idx += 1

        cap.release()

        # Merge contiguous detections of the same instance id.
        consolidated: Dict[int, Annotation] = {}
        for annotation in video_annotations:
            track_id = annotation.instance_id
            if track_id not in consolidated:
                consolidated[track_id] = annotation
            else:
                consolidated[track_id].end_time = annotation.end_time

        annotations_db[video_id] = list(consolidated.values())
        persist_annotations_for_video(video_id)
        detection_status_db[video_id] = {
            "status": "done",
            "message": f"Detection complete with {len(annotations_db[video_id])} tracked objects",
        }
    except Exception as err:
        detection_status_db[video_id] = {
            "status": "error",
            "message": str(err),
        }
