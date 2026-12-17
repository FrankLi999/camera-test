from pathlib import Path
import mediapipe as mp

BaseOptions = mp.tasks.BaseOptions
UniversalEmbedder = mp.tasks.retrieval.UniversalEmbedder
UniversalEmbedderOptions = mp.tasks.retrieval.UniversalEmbedderOptions


def get_model_path() -> str:
  """Downloads the 440M text-vision LiteRT-LM bundle if not already cached."""
  return "models/embeddinggemma-2/embeddinggemma-2-text-vision-440m/embeddinggemma-2-text-vision-440m.litertlm"


def validate_passport_photo(
    image_path: str,
    model_path: str,
    min_positive_margin: float = 0.02,
) -> dict:
  """
    Validates a passport photo against compliance rules using cross-modal
    embeddings.
    """
  # Define paired criteria: (Rule Name, Compliant Prompt, Non-Compliant Prompt)
  compliance_checks = [
      (
          "Background",
          (
              "A studio portrait on a plain, uniform solid white or off-white"
              " background with no shadows"
          ),
          (
              "A photo with a cluttered, patterned, outdoor, or dark shadowed"
              " background"
          ),
      ),
      (
          "Pose & Framing",
          (
              "A centered, front-facing head-and-shoulders passport portrait"
              " looking directly at the camera"
          ),
          (
              "A side profile photo, tilted head, selfie angle, or full-body"
              " shot"
          ),
      ),
      (
          "Expression",
          (
              "A person with a neutral facial expression, mouth closed, and"
              " both eyes clearly open"
          ),
          (
              "A person smiling broadly with teeth showing, laughing, winking,"
              " or eyes closed"
          ),
      ),
      (
          "Obstructions & Eyewear",
          (
              "A clear unobstructed face without sunglasses, tinted glasses,"
              " hats, or hair covering the eyes"
          ),
          (
              "A person wearing sunglasses, heavy glare on eyeglasses, a hat,"
              " headphones, or a face mask"
          ),
      ),
      (
          "Lighting & Focus",
          (
              "A sharp, evenly lit, high-resolution photograph with natural"
              " skin tones"
          ),
          (
              "A blurry, overexposed, underexposed, or heavily filtered"
              " photograph"
          ),
      ),
  ]

  options = UniversalEmbedderOptions(
      base_options=BaseOptions(model_asset_path=model_path),
      l2_normalize=True,
  )

  image_bytes = Path(image_path).read_bytes()
  results = {}
  all_passed = True

  with UniversalEmbedder.create_from_options(options) as embedder:
    # 1. Embed the candidate passport photo once
    image_embedding = embedder.embed_image(image_bytes).embeddings[0]

    # 2. Compare against each compliant vs. non-compliant text pair
    for rule_name, pos_prompt, neg_prompt in compliance_checks:
      pos_emb = embedder.embed_text(pos_prompt).embeddings[0]
      neg_emb = embedder.embed_text(neg_prompt).embeddings[0]

      pos_score = UniversalEmbedder.cosine_similarity(image_embedding, pos_emb)
      neg_score = UniversalEmbedder.cosine_similarity(image_embedding, neg_emb)
      margin = pos_score - neg_score

      passed = margin >= min_positive_margin
      if not passed:
        all_passed = False

      results[rule_name] = {
          "passed": passed,
          "compliant_similarity": round(pos_score, 4),
          "non_compliant_similarity": round(neg_score, 4),
          "margin": round(margin, 4),
      }

  return {
      "image_path": image_path,
      "overall_valid": all_passed,
      "checks": results,
  }


if __name__ == "__main__":
  model_file = get_model_path()
  sample_image = "data/id_photos/passport_compliant_female.jpg"

  if not Path(sample_image).exists():
    raise FileNotFoundError(
        f"Place a test image at '{sample_image}' before running."
    )

  report = validate_passport_photo(sample_image, model_file)

  print(f"Overall Passport Photo Valid: {report['overall_valid']}\n")
  for rule, metrics in report["checks"].items():
    status = "PASS" if metrics["passed"] else "FAIL"
    print(
        f"[{status}] {rule:<22} | "
        f"Compliant: {metrics['compliant_similarity']:.4f} | "
        f"Non-Compliant: {metrics['non_compliant_similarity']:.4f} | "
        f"Margin: {metrics['margin']:+.4f}"
    )
