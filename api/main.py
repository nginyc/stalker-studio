import uvicorn

import os
import uuid
from typing import Dict, List

from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from detection import run_yolo_task
from models import Annotation, VideoRecord
from store import (
    annotations_db,
    detection_status_db,
    find_video,
    group_videos,
    load_annotations_for_video,
    load_dataset,
    persist_annotations_for_video,
)

app = FastAPI(title="Video Tracker API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

load_dataset()


@app.get("/api/videos")
async def get_videos() -> Dict[str, Dict[str, List[VideoRecord]]]:
    return group_videos()


@app.get("/api/videos/{video_id}/stream")
async def stream_video(video_id: str) -> FileResponse:
    video = find_video(video_id)
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")

    video_path = video["filepath"]
    if not os.path.exists(video_path):
        raise HTTPException(status_code=404, detail="Video file not found on disk")
    return FileResponse(video_path, media_type="video/mp4")


@app.post("/api/videos/{video_id}/detect")
async def run_detection(video_id: str, background_tasks: BackgroundTasks) -> Dict[str, str]:
    video = find_video(video_id)
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")

    video_path = video["filepath"]
    if not os.path.exists(video_path):
        raise HTTPException(status_code=404, detail="Video file not found on disk")

    detection_status_db[video_id] = {
        "status": "processing",
        "message": "Running YOLO detection",
    }
    background_tasks.add_task(
        run_yolo_task,
        video_id,
        video_path,
        annotations_db,
        detection_status_db,
        persist_annotations_for_video,
    )
    return {"status": "processing", "message": "YOLO detection started in background"}


@app.get("/api/videos/{video_id}/detect/status")
async def get_detection_status(video_id: str) -> Dict[str, str]:
    video = find_video(video_id)
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")

    return detection_status_db.get(
        video_id,
        {"status": "idle", "message": "No detection started"},
    )


@app.get("/api/videos/{video_id}/annotations", response_model=List[Annotation])
async def get_annotations(video_id: str) -> List[Annotation]:
    return load_annotations_for_video(video_id)


@app.put("/api/videos/{video_id}/annotations", response_model=List[Annotation])
async def update_annotations(video_id: str, annotations: List[Annotation]) -> List[Annotation]:
    if not find_video(video_id):
        raise HTTPException(status_code=404, detail="Video not found")

    # Replace the video annotation set in one write so timeline edits can be persisted efficiently.
    annotations_db[video_id] = annotations
    persist_annotations_for_video(video_id)
    return annotations


@app.post("/api/videos/{video_id}/annotations", response_model=Annotation)
async def create_annotation(video_id: str, annotation: Annotation) -> Annotation:
    load_annotations_for_video(video_id)

    if not annotation.id:
        annotation.id = str(uuid.uuid4())

    if video_id not in annotations_db:
        annotations_db[video_id] = []

    for idx, existing_annotation in enumerate(annotations_db[video_id]):
        if existing_annotation.id == annotation.id:
            annotations_db[video_id][idx] = annotation
            persist_annotations_for_video(video_id)
            return annotation

    annotations_db[video_id].append(annotation)
    persist_annotations_for_video(video_id)
    return annotation


@app.delete("/api/videos/{video_id}/annotations/{annotation_id}")
async def delete_annotation(video_id: str, annotation_id: str) -> Dict[str, str]:
    if not find_video(video_id):
        raise HTTPException(status_code=404, detail="Video not found")

    load_annotations_for_video(video_id)

    if video_id not in annotations_db:
        raise HTTPException(status_code=404, detail="Video not found")

    initial_length = len(annotations_db[video_id])
    annotations_db[video_id] = [
        annotation
        for annotation in annotations_db[video_id]
        if annotation.id != annotation_id
    ]

    if len(annotations_db[video_id]) == initial_length:
        raise HTTPException(status_code=404, detail="Annotation not found")

    persist_annotations_for_video(video_id)

    return {"status": "success"}


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)
