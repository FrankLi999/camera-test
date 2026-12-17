import numpy as np
from litert_lm import Backend, Content, EmbeddingEngine

# Point directly to the .litertlm file in your local directory
MODEL_PATH = "models/embeddinggemma-2/embeddinggemma-2-text-vision-440m/embeddinggemma-2-text-vision-440m.litertlm"

def cosine_similarity(a, b):
    a, b = np.array(a), np.array(b)
    return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b)))

# Initialize offline engine (use Backend.CPU() or Backend.GPU())
with EmbeddingEngine(
    MODEL_PATH,
    backend=Backend.CPU(),
    vision_backend=Backend.CPU(),
) as engine:
    # 1. Embed the candidate face photo
    img_emb = engine.compute_embedding(
        Content.ImageFile("data/id_photos/passport_compliant_female.jpg")
    ).embedding

    # 2. Embed positive & negative passport criteria
    # EmbeddingGemma 2 uses task prefixes for text queries
    valid_prompt = (
        "task: search result | query: a compliant passport photo of a single person "
        "facing forward with a neutral expression, eyes open, even lighting, and a plain white background"
    )
    invalid_prompt = (
        "task: search result | query: a casual selfie, group photo, sunglasses, hat, "
        "heavy shadows, tilted head, or cluttered background"
    )

    valid_emb = engine.compute_embedding(valid_prompt).embedding
    invalid_emb = engine.compute_embedding(invalid_prompt).embedding

    # 3. Compare similarities in the shared 768d vector space
    valid_score = cosine_similarity(img_emb, valid_emb)
    invalid_score = cosine_similarity(img_emb, invalid_emb)

    print(f"Valid passport score:   {valid_score:.4f}")
    print(f"Invalid photo score:    {invalid_score:.4f}")
    print("Passed basic check:", valid_score > invalid_score)
