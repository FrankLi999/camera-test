from mediapipe.tasks.python import BaseOptions, decision
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import decision

BaseOptions = mp.tasks.BaseOptions
DecisionMaker = mp.tasks.decision.DecisionMaker
DecisionMakerOptions = mp.tasks.decision.DecisionMakerOptions
BooleanQuestion = mp.tasks.decision.BooleanQuestion
ChoiceQuestion = mp.tasks.decision.ChoiceQuestion

MODEL_PATH = "models/embeddinggemma-2/embeddinggemma-2-text-vision-440m/embeddinggemma-2-text-vision-440m.litertlm"
base_options = python.BaseOptions(model_asset_path=MODEL_PATH)
options = decision.DecisionMakerOptions(
    base_options=base_options,
    # max_num_tokens=512,
)


# 3. Define passport validation criteria as a structured schema
passport_schema = {
    "single_person": decision.BooleanQuestion(
        condition="A centered, front-facing portrait of a single person.",
        threshold=0.5,
    ),
    "plain_background": decision.BooleanQuestion(
        condition="The background is plain white or off-white with no objects, patterns, or shadows.",
        threshold=0.5,
    ),
    "neutral_expression": decision.BooleanQuestion(
        condition="The person has a neutral facial expression with mouth closed and eyes open looking directly at the camera.",
        threshold=0.5,
    ),
    "no_obstructions": decision.BooleanQuestion(
        condition="The face is fully visible with no sunglasses, tinted glasses, hats, or head coverings obscuring facial features.",
        threshold=0.5,
    ),
    "lighting_quality": decision.ScoreQuestion(
        rubric=[
            "Unusable: heavily blurred, dark, overexposed, or harsh shadows across the face",
            "Poor: uneven lighting, slight motion blur, or glare on skin",
            "Acceptable: clear focus with minor shadows",
            "Good: sharp focus, natural skin tones, and even lighting",
            "Studio quality: crisp focus, balanced exposure, zero glare or shadows",
        ],
        instructions="Rate the photographic lighting and sharpness of this ID portrait.",
    ),
}

def validate_passport_photo(image_path: str) -> dict:
    # Load image using MediaPipe's Image wrapper
    # mp_image = mp.Image.create_from_file(image_path)
    
    with decision.DecisionMaker.create_from_options(options) as maker:
        # Optional: prewarm caches the question embeddings for faster repeated calls
        maker.prewarm_schema(passport_schema)

        # Evaluate all validation checks against the image
        results = maker.evaluate_schema(image_path, passport_schema)

    report = {}
    all_passed = True

    for check_name, res in results.items():
        if isinstance(res, decision.BooleanResult):
            report[check_name] = {
                "passed": res.value,
                "confidence": round(res.probability_true, 4),
            }
            if not res.value:
                all_passed = False
        elif isinstance(res, decision.ScoreResult):
            # expected_score is 0-indexed over the rubric (0.0 to 4.0)
            score_1_to_5 = res.expected_score + 1.0
            passed = score_1_to_5 >= 3.5
            report[check_name] = {
                "passed": passed,
                "score": round(score_1_to_5, 2),
            }
            if not passed:
                all_passed = False

    return {"valid_passport_photo": all_passed, "checks": report}


if __name__ == "__main__":
    validation_result = validate_passport_photo("data/id_photos/passport_compliant_female.jpg")
    print(f"Overall Valid: {validation_result['valid_passport_photo']}")
    for check, details in validation_result["checks"].items():
        print(f" - {check}: {details}")