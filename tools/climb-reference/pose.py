"""The climber's 3D joints from a video frame, with SAM 3D Body on Apple chips."""
import cv2
import numpy as np
from mlx_vlm.models.sam3d_body.generate import SAM3DPredictor
from mlx_vlm.utils import get_model_path, load_model

MODEL = 'mlx-community/sam-3d-body-dinov3-bf16'
# Rows of the model's 70 keypoints (sam_3d_body/metadata/mhr70.py). x is right, y is down, z is into the wall.
L_SHOULDER, R_SHOULDER, L_HIP, R_HIP, L_KNEE, R_KNEE, L_ANKLE, R_ANKLE = 5, 6, 9, 10, 11, 12, 13, 14


def load():
    model = load_model(get_model_path(MODEL), strict=False)
    return SAM3DPredictor(model, model.config)


def read(video, index):
    video.set(cv2.CAP_PROP_POS_FRAMES, int(index))
    ok, frame = video.read()
    return frame if ok else None


def background(video, count):
    return np.median(np.stack([read(video, i) for i in np.linspace(5, count - 10, 31)]), 0).astype(np.uint8)


def climber_box(frame, empty):
    """The biggest thing that differs from the empty wall, or None. Loses the climber when the camera drifts."""
    difference = cv2.GaussianBlur(cv2.absdiff(frame, empty), (7, 7), 0).max(2)
    mask = cv2.morphologyEx((difference > 32).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5)))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((41, 25)))
    count, _, stats, _ = cv2.connectedComponentsWithStats(mask)
    if count < 2:
        return None
    x, y, w, h = stats[1 + int(stats[1:, cv2.CC_STAT_AREA].argmax()), :4]
    height, width = frame.shape[:2]
    if h < 96 or h > .45 * height:
        return None
    pad = .12 * max(w, h)
    return [float(max(0, x - pad)), float(max(0, y - pad)), float(min(width, x + w + pad)), float(min(height, y + h + pad))]


def joints(predictor, frame, box):
    """70 keypoints in metres, or None when the model sees the climber facing the camera"""
    points = predictor.predict(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB), bbox=box)['pred_keypoints_3d']
    return points if points[L_SHOULDER][0] < points[R_SHOULDER][0] else None
