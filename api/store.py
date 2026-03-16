import glob
import json
import os
from typing import Dict, List, Optional

import cv2

from models import Annotation, VideoRecord

VIDEOS: List[VideoRecord] = []
# annotations[video_id] -> List[Annotation]
annotations_db: Dict[str, List[Annotation]] = {}
detection_status_db: Dict[str, Dict[str, str]] = {}

DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
VIDEOS_DIR = os.path.join(DATA_DIR, "videos")
ANNOTATIONS_DIR = os.path.join(DATA_DIR, "annotations")


def load_dataset(data_dir: Optional[str] = None) -> None:
	base_dir = data_dir or VIDEOS_DIR
	if not os.path.exists(base_dir):
		return

	VIDEOS.clear()
	video_id_counter = 1

	scene_dirs = [
		directory
		for directory in os.listdir(base_dir)
		if os.path.isdir(os.path.join(base_dir, directory))
	]

	roots = [base_dir] if not scene_dirs else [os.path.join(base_dir, scene) for scene in scene_dirs]

	for root in roots:
		scene = os.path.basename(root)
		video_files = glob.glob(os.path.join(root, "*.mpeg")) + glob.glob(
			os.path.join(root, "*.mp4")
		)

		for video_file in video_files:
			filename = os.path.basename(video_file)
			parts = filename.split("_")

			camera_name = "Unknown Camera"
			if len(parts) >= 3:
				camera_part = parts[2].split(".")[0]
				camera_name = camera_part.capitalize()

			duration = 10.0
			cap = None
			try:
				cap = cv2.VideoCapture(video_file)
				if cap.isOpened():
					fps = float(cap.get(cv2.CAP_PROP_FPS))
					frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
					if fps > 0:
						duration = frame_count / fps
			except Exception:
				pass
			finally:
				if cap is not None:
					cap.release()

			VIDEOS.append(
				{
					"id": f"vid_{video_id_counter}",
					"date": scene,
					"camera": camera_name,
					"clip_name": filename,
					"duration": duration,
					"filepath": video_file,
				}
			)
			video_id_counter += 1


def find_video(video_id: str) -> Optional[VideoRecord]:
	return next((video for video in VIDEOS if video["id"] == video_id), None)


def group_videos() -> Dict[str, Dict[str, List[VideoRecord]]]:
	grouped: Dict[str, Dict[str, List[VideoRecord]]] = {}
	for video in VIDEOS:
		date = video["date"]
		camera = video["camera"]
		if date not in grouped:
			grouped[date] = {}
		if camera not in grouped[date]:
			grouped[date][camera] = []
		grouped[date][camera].append(video)
	return grouped


def _annotation_file(video_id: str) -> str:
	return os.path.join(ANNOTATIONS_DIR, f"{video_id}.json")


def _annotation_to_dict(annotation: Annotation) -> Dict[str, object]:
	if hasattr(annotation, "model_dump"):
		return annotation.model_dump()
	return annotation.dict()  # type: ignore[no-any-return]


def load_annotations_for_video(video_id: str) -> List[Annotation]:
	if video_id in annotations_db:
		return annotations_db[video_id]

	os.makedirs(ANNOTATIONS_DIR, exist_ok=True)
	path = _annotation_file(video_id)
	if not os.path.exists(path):
		annotations_db[video_id] = []
		return annotations_db[video_id]

	try:
		with open(path, "r", encoding="utf-8") as file:
			raw_items = json.load(file)

		items: List[Annotation] = []
		for raw_item in raw_items:
			if hasattr(Annotation, "model_validate"):
				items.append(Annotation.model_validate(raw_item))
			else:
				items.append(Annotation(**raw_item))

		annotations_db[video_id] = items
	except Exception:
		annotations_db[video_id] = []

	return annotations_db[video_id]


def persist_annotations_for_video(video_id: str) -> None:
	os.makedirs(ANNOTATIONS_DIR, exist_ok=True)
	path = _annotation_file(video_id)
	items = [_annotation_to_dict(annotation) for annotation in annotations_db.get(video_id, [])]
	with open(path, "w", encoding="utf-8") as file:
		json.dump(items, file, indent=2)
