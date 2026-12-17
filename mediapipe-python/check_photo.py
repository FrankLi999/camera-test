import numpy as np
from litert_lm import Backend, Content, EmbeddingEngine

MODEL_PATH = "models/embeddinggemma-2/embeddinggemma-2-text-vision-440m/embeddinggemma-2-text-vision-440m.litertlm"


def cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    a = np.array(vec_a, dtype=np.float32)
    b = np.array(vec_b, dtype=np.float32)
    return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b)))


def validate_passport_photo(image_path: str, model_path: str = MODEL_PATH) -> dict:
    # Use GPU for faster vision encoding, or fallback to Backend.CPU()
    backend = Backend.GPU()

    # Define paired positive (compliant) and negative (non-compliant) criteria
    validation_rules = {
        "background": (
            "A studio portrait photo with a plain, uniform white or off-white background",
            "A photo with a cluttered, patterned, outdoor, or dark background",
        ),
        "expression": (
            "A frontal portrait of a person with a neutral facial expression and mouth closed",
            "A person smiling widely, laughing, frowning, or looking away from the camera",
        ),
        "framing_and_lighting": (
            "A well-lit, sharp, front-facing headshot with even lighting and no shadows on the face",
            "A blurry photo, side profile, or portrait with harsh shadows and glare",
        ),
        "accessories": (
            "A clear face with eyes completely visible and no sunglasses or hats",
            "A person wearing dark sunglasses, tinted glasses, a hat, or a face covering",
        ),
    }

    results = {}

    with EmbeddingEngine(
        model_path,
        backend=backend,
        vision_backend=backend,
    ) as engine:
        # 1. Embed the candidate passport photo
        image_emb = engine.compute_embedding(Content.ImageFile(image_path)).embedding

        # 2. Compare image embedding against each positive/negative text pair
        for rule_name, (positive_prompt, negative_prompt) in validation_rules.items():
            pos_emb = engine.compute_embedding(positive_prompt).embedding
            neg_emb = engine.compute_embedding(negative_prompt).embedding

            pos_score = cosine_similarity(image_emb, pos_emb)
            neg_score = cosine_similarity(image_emb, neg_emb)

            # Simple relative margin check (tune threshold on your dataset)
            margin = pos_score - neg_score
            results[rule_name] = {
                "passed": margin > 0.02,
                "positive_score": round(pos_score, 4),
                "negative_score": round(neg_score, 4),
                "margin": round(margin, 4),
            }

    overall_pass = all(item["passed"] for item in results.values())
    return {"overall_pass": overall_pass, "checks": results}


if __name__ == "__main__":
    report = validate_passport_photo("data/id_photos/passport_compliant_female.jpg")
    print(f"Overall Valid: {report['overall_pass']}")
    for check, metrics in report["checks"].items():
        status = "PASS" if metrics["passed"] else "FAIL"
        print(f"- {check}: {status} (margin: {metrics['margin']:+.4f}) (positive_score: {metrics['positive_score']:+.4f}) (negative_score: {metrics['negative_score']:+.4f})")
