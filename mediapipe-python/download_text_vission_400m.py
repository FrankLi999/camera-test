import mediapipe as mp
from huggingface_hub import hf_hub_download

model_file = hf_hub_download(
    repo_id="litert-community/embeddinggemma-2-text-vision-440m-litert-lm",
    filename="embeddinggemma-2-text-vision-440m.litertlm",
)