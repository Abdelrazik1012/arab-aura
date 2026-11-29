"""Unit tests for Arab Aura ResNet-50 Fashion Vision & Cosine Similarity Engine."""

import unittest

from app.model import EMBEDDING_DIM, FashionVisionEngine, cosine_similarity


class TestFashionVisionEngine(unittest.TestCase):
    def setUp(self):
        self.engine = FashionVisionEngine()

    def test_cosine_similarity_properties(self):
        self.assertAlmostEqual(cosine_similarity([1.0, 0.0, 0.0], [1.0, 0.0, 0.0]), 1.0, places=5)
        self.assertAlmostEqual(cosine_similarity([1.0, 0.0, 0.0], [0.0, 1.0, 0.0]), 0.0, places=5)
        self.assertAlmostEqual(cosine_similarity([1.0, 0.0], [-1.0, 0.0]), -1.0, places=5)

    def test_predict_returns_2048d_normalized_embedding_and_latency(self):
        res = self.engine.predict(category_hint="Classic Denim Jeans")
        self.assertEqual(res["categorySlug"], "men_pants")
        self.assertEqual(res["embeddingDim"], EMBEDDING_DIM)
        self.assertEqual(len(res["embedding"]), EMBEDDING_DIM)
        self.assertGreaterEqual(res["inferenceTimeMs"], 0.0)
        # Verify L2 norm is ~1.0
        norm = sum(v * v for v in res["embedding"]) ** 0.5
        self.assertAlmostEqual(norm, 1.0, places=3)

    def test_duplicate_detection_via_cosine_similarity(self):
        self.engine.index_product(product_id="p-101", title="Polo Cotton T-Shirt")
        query = self.engine.predict(category_hint="Polo Cotton T-Shirt")
        matches = self.engine.find_similar(query["embedding"], top_k=3)
        self.assertEqual(len(matches), 1)
        self.assertEqual(matches[0]["productId"], "p-101")
        self.assertTrue(matches[0]["isPotentialDuplicate"])
        self.assertAlmostEqual(matches[0]["cosineSimilarity"], 1.0, places=3)

    def test_polo_shirt_classifies_as_tshirt_not_formal_shirt(self):
        res = self.engine.predict(category_hint="Polo Shirt")
        self.assertEqual(res["categorySlug"], "men_tshirts")
        self.assertIn("Polo", res["objectName"])

    def test_eval_metrics_loaded_from_empirical_artifact(self):
        metrics = self.engine.get_eval_metrics()
        self.assertTrue(metrics.get("evaluated"))
        self.assertGreater(metrics["testMetrics"]["accuracy"], 0.70)
        self.assertEqual(metrics["visualSimilarityMetrics"]["embeddingDim"], EMBEDDING_DIM)
        self.assertEqual(len(metrics["perClassMetrics"]), 10)


if __name__ == "__main__":
    unittest.main()
