# Stalker Studio

A full-stack web application demo for multi-camera video object tracking and timestamped annotations. 

![Demo](./public/demo.png)

**Features**
- Browse and select from a library of videos grouped by scene and camera.
- Stream video clips with play/pause, speed control, and fullscreen support.
- Interactive timeline for creating, resizing, and deleting annotation segments.
- Auto-detection of people in videos using Ultralytics YOLO + ByteTrack


## Technology Architecture & "Why?"

This application relies on a modern stack split cleanly between building a smooth, interactive user experience on the frontend, and handling heavy AI computation on the backend:

1. **Frontend**: React (via React Router / Vite) + TypeScript + Tailwind CSS
   * **Why not Vanilla JS?** Managing complex client-side state (like tracking active drag events on a timeline, syncing video playback time with a UI, and propagating API updates) with plain JavaScript leads to "spaghetti code." React allows us to declare our UI cleanly using discrete components and automatically updates the view when our tracking states change.
   * **TypeScript** ensures we don't accidentally pass a string when an API expects a number.
   * **Tailwind CSS** enables rapid, uniform prototyping of a sleek, dark-mode professional UI.

2. **Backend**: Python + FastAPI + Ultralytics (YOLO)
   * **Why Python?** Python is the uncontested king of AI ecosystems. By keeping the AI layer isolated from the frontend, we can easily run `ultralytics` YOLO models natively without forcing heavy compilation steps to the browser.
   * **FastAPI** provides a blazingly fast and simple API server.

---

## Local Setup

### Note on Node.js Version
Ensure you are using at least Node v20.19 (e.g., via `nvm use 20.19`) before running the frontend.

### 1. Backend API Setup
The backend serves the video files and handles the YOLO object detection processing. 

**Dataset Preparation:**
This project uses the Multi-Camera Real Scene Video Dataset from Kaggle. 
1. Download the dataset from [Kaggle](https://www.kaggle.com/datasets/maadaaai/mulit-camera-real-scene-video-dataset).
2. Extract the data.
3. Place the `scene_*` folders inside `api/data/`.
4. Convert all `.mpeg` videos to browser-friendly `.mp4` files (H.264/AAC):

```bash
cd api
find data -type f -name "*.mpeg" -print0 | while IFS= read -r -d '' f; do
   ffmpeg -y -i "$f" -map "0:v:0" -map "0:a?" -c:v libx264 -preset medium -crf 23 -pix_fmt yuv420p -c:a aac -movflags +faststart "${f%.mpeg}.mp4" && rm "$f"
done
```

The final structure should look like: `api/data/scene_S001/scene_S001_cam02.mp4`.

**Installation:**
```bash
cd api
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Run the backend server
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```
> The API will be available at `http://localhost:8000`

### 2. Frontend WebApp Setup
The frontend serves the user interface and connects to the backend API.

```bash
# In the root repo directory, install dependencies
npm install

# Start the Vite development server
npm run dev
```
> Open `http://localhost:5173` to view the application in your browser.

---

## Docker Setup (Frontend)

This repository includes a multi-stage `Dockerfile` that builds and runs the React Router frontend in production mode.

### What this Docker image includes
1. Installs dependencies.
2. Builds the frontend/server bundle (`npm run build`).
3. Starts the production server (`npm run start`).

> This Dockerfile packages the Node frontend app only. The Python/FastAPI backend in `api/` still needs to run separately (for example using the local setup above) so API calls to `http://localhost:8000/api` succeed.

### Build the image

```bash
docker build -t stalker-studio-web .
```

### Run the container

```bash
docker run --rm -p 3000:3000 -e PORT=3000 --name stalker-studio-web stalker-studio-web
```

Open `http://localhost:3000` in your browser.
