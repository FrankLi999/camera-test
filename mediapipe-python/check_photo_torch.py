# https://developers.googleblog.com/embeddinggemma-2-the-developer-guide/
import os
import torch
from PIL import Image
from sentence_transformers import SentenceTransformer

# Force offline mode so libraries never attempt to reach huggingface.co
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"

LOCAL_MODEL_DIR = "models/embeddinggemma-2-transformers-embeddinggemma-2-v1"

# Setting audio_config=None loads only Text (270M) + Vision (170M) = 440M
model = SentenceTransformer(
    LOCAL_MODEL_DIR,
    device="cuda" if torch.cuda.is_available() else "cpu",
    local_files_only=True,
    model_kwargs={
        "torch_dtype": torch.bfloat16 if torch.cuda.is_available() else torch.float32,
        "local_files_only": True,
    },
    config_kwargs={"audio_config": None},
)

# 1. Embed the face photo (media inputs do not use a prompt_name)
image = Image.open("data/id_photos/passport_compliant_female.jpg").convert("RGB")
image_emb = model.encode({"image": image}, normalize_embeddings=True)

# 2. Embed passport compliance descriptions
criteria = [
    "A compliant biometric passport headshot: single person looking straight at the camera, neutral expression, plain white background, no glasses or hats.",
    "Non-compliant photo: smiling, head turned, sunglasses, hat, shadows on face, busy background, or multiple people.",
]
text_embs = model.encode(
    criteria,
    prompt_name="SearchQuery",
    normalize_embeddings=True,
)

# 3. Compute cosine similarity
scores = model.similarity(image_emb, text_embs)[0]
print(f"Compliant similarity:     {scores[0].item():.4f}")
print(f"Non-compliant similarity: {scores[1].item():.4f}")
