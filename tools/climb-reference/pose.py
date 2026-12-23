"""The climber's 3D joints from a video frame, with SAM 3D Body on Apple chips."""
import cv2
import numpy as np
from mlx_vlm.models.sam3d_body.generate import SAM3DPredictor
from mlx_vlm.utils import get_model_path, load_model

MODEL = 'mlx-community/sam-3d-body-dinov3-bf16'


def load():
    model = load_model(get_model_path(MODEL), strict=False)
    return SAM3DPredictor(model, model.config)


def read(video, index):
    video.set(cv2.CAP_PROP_POS_FRAMES, int(index))
    ok, frame = video.read()
    return frame if ok else None


def joints(predictor, frame, box):
    """70 keypoints in metres: x is right, y is down, z is away from the camera"""
    return predictor.predict(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB), bbox=box)['pred_keypoints_3d']
