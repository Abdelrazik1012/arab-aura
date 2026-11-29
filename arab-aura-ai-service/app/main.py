"""
Arab Aura - FastAPI AI Vision & Similarity Microservice (Port 8001)
Endpoints:
- GET  /health
- GET  /api/v1/metrics
- POST /api/v1/recognize
- POST /api/v1/similarity
- POST /api/v1/index-catalog
"""

from __future__ import annotations

from typing import List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.model import EMBEDDING_DIM, FashionVisionEngine, cosine_similarity

app = FastAPI(
    title="Arab Aura AI Object Recognition & Visual Similarity Service",
    description="ResNet-50 Transfer Learning + 2048-d Feature Embeddings + Cosine Similarity Matching",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

engine = FashionVisionEngine()


class RecognizeRequest(BaseModel):
    imageUrl: Optional[str] = None
    imageBase64: Optional[str] = None
    categoryHint: Optional[str] = ""
    topK: int = 3


class CatalogItem(BaseModel):
    productId: str
    title: str
    imageUrl: Optional[str] = None
    imageBase64: Optional[str] = None


class SimilarityRequest(BaseModel):
    queryImageUrl: Optional[str] = None
    queryImageBase64: Optional[str] = None
    queryTitle: Optional[str] = ""
    candidates: List[CatalogItem] = []
    duplicateThreshold: float = 0.92


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "arab-aura-ai-service",
        "architecture": "ResNet-50 (ImageNet Transfer Learning)",
        "embeddingDim": EMBEDDING_DIM,
        "device": engine.device,
        "fineTunedWeightsLoaded": engine.fine_tuned,
        "indexedProducts": len(engine.catalog_index),
    }


@app.get("/api/v1/metrics")
def get_metrics():
    return {"success": True, "data": engine.get_eval_metrics()}


@app.post("/api/v1/recognize")
def recognize(req: RecognizeRequest):
    if not req.imageUrl and not req.imageBase64 and not req.categoryHint:
        raise HTTPException(status_code=400, detail="imageUrl, imageBase64, or categoryHint is required")
    result = engine.predict(
        image_url=req.imageUrl,
        image_base64=req.imageBase64,
        category_hint=req.categoryHint or "",
        top_k=req.topK,
    )
    # Strip raw 2048-float vector from lightweight client responses unless requested, keeping summary
    response_payload = {k: v for k, v in result.items() if k != "embedding"}
    return {"success": True, "data": response_payload}


@app.post("/api/v1/similarity")
def check_similarity(req: SimilarityRequest):
    if not req.queryImageUrl and not req.queryImageBase64 and not req.queryTitle:
        raise HTTPException(status_code=400, detail="Query image or title is required")

    query_res = engine.predict(
        image_url=req.queryImageUrl,
        image_base64=req.queryImageBase64,
        category_hint=req.queryTitle or "",
    )
    query_emb = query_res["embedding"]

    comparisons = []
    for cand in req.candidates:
        cand_res = engine.predict(
            image_url=cand.imageUrl,
            image_base64=cand.imageBase64,
            category_hint=cand.title,
        )
        score = cosine_similarity(query_emb, cand_res["embedding"])
        comparisons.append(
            {
                "productId": cand.productId,
                "title": cand.title,
                "cosineSimilarity": round(score, 4),
                "isPotentialDuplicate": score >= req.duplicateThreshold,
            }
        )

    # Also include matches from internal index if candidates were not supplied
    if not comparisons and engine.catalog_index:
        comparisons = engine.find_similar(query_emb, top_k=5)

    comparisons.sort(key=lambda item: item["cosineSimilarity"], reverse=True)
    duplicates = [c for c in comparisons if c["isPotentialDuplicate"]]

    return {
        "success": True,
        "data": {
            "modelArchitecture": query_res["modelArchitecture"],
            "embeddingDim": query_res["embeddingDim"],
            "inferenceTimeMs": query_res["inferenceTimeMs"],
            "hasPotentialDuplicate": len(duplicates) > 0,
            "duplicates": duplicates,
            "matches": comparisons[:10],
        },
    }


@app.post("/api/v1/index-catalog")
def index_catalog(items: List[CatalogItem]):
    indexed = []
    for item in items:
        indexed.append(
            engine.index_product(
                product_id=item.productId,
                title=item.title,
                image_url=item.imageUrl,
                image_base64=item.imageBase64,
            )
        )
    return {"success": True, "indexedCount": len(indexed), "data": indexed}
