"""Bridge between FastAPI and the Task 3 ML Inference Engine."""
from __future__ import annotations

import sys

from .config import PROJECT_ROOT, settings

if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from ml_engine.inference import FraudInferenceEngine, get_inference_engine


def get_ml_engine(reload: bool = False) -> FraudInferenceEngine:
    """Return the singleton FraudInferenceEngine configured for this backend."""
    return get_inference_engine(artifact_dir=settings.ml_artifact_dir, reload=reload)
