from pydantic import BaseModel
from typing import Optional, TypedDict

class Annotation(BaseModel):
    id: Optional[str] = None
    instance_id: int
    label: str
    start_time: float
    end_time: float

class VideoInfo(BaseModel):
    id: str
    date: str
    camera: str
    clip_name: str
    duration: float


class VideoRecord(TypedDict):
    id: str
    date: str
    camera: str
    clip_name: str
    duration: float
    filepath: str
