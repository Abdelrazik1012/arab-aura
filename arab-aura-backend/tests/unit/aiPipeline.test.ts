// tests/unit/aiPipeline.test.ts
import { describe, it, expect, vi } from "vitest";
import {
  getProductAiInsights,
  queryMarketAssistant,
  virtualTryOn,
  recognizeProductObject,
  checkDuplicateProduct,
  getModelMetrics,
} from "../../src/controllers/aiController";
import { Product } from "../../src/models/Product";
import { ObjectRecognition } from "../../src/models/ObjectRecognition";
import { openApiSpec } from "../../src/routes/docsRoutes";
import { Request, Response } from "express";

describe("AI & Computer Vision Pipeline Unit Tests", () => {
  const createMockResponse = () => {
    const res: Partial<Response> = {};
    res.status = vi.fn().mockReturnValue(res);
    res.json = vi.fn().mockReturnValue(res);
    return res as Response;
  };

  it("should handle empty or corrupt product insights payload gracefully without crashing", async () => {
    const req = { body: {} } as Request;
    const res = createMockResponse();

    await getProductAiInsights(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: expect.objectContaining({
          fitAdvisor: expect.any(Object),
          fabricCare: expect.any(Object),
          marketStats: expect.any(Object),
        }),
      })
    );
  });

  it("should accurately calculate BMI and recommend appropriate Egyptian size", async () => {
    const req = {
      body: {
        title: "تيشيرت بولو قطن مصري",
        category: "tshirt",
        height: "185",
        weight: "95", // BMI ~ 27.7 => L / XL
      },
    } as Request;
    const res = createMockResponse();

    await getProductAiInsights(req, res);

    const callArgs = (res.json as any).mock.calls[0][0];
    expect(callArgs.success).toBe(true);
    expect(callArgs.data.fitAdvisor.recommendedSize).toBe("L");
  });

  it("should provide specialized Egyptian cotton care guidelines for pure cotton items", async () => {
    const req = {
      body: {
        title: "قميص قطن جيزة 94",
        material: "قطن مصري 100%",
        price: 550,
      },
    } as Request;
    const res = createMockResponse();

    await getProductAiInsights(req, res);

    const responseData = (res.json as any).mock.calls[0][0].data;
    expect(responseData.fabricCare.wash).toContain("30° مئوية");
    expect(responseData.fabricCare.wash).toContain("الصبغات القطنية المصرية");
  });

  it("should reject empty query to AI market assistant with HTTP 400", async () => {
    const req = { body: { query: "" } } as Request;
    const res = createMockResponse();

    await queryMarketAssistant(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, message: "يرجى كتابة سؤال أو استفسار للذكاء الاصطناعي" })
    );
  });

  it("should return resilient domain insights on sales & October/Menoufia demand when external API is offline", async () => {
    const req = {
      body: {
        query: "ما هي المنتجات الأعلى مبيعاً في 6 أكتوبر والمنوفية؟",
        storeName: "Town Team",
        city: "مدينة 6 أكتوبر",
      },
    } as Request;
    const res = createMockResponse();

    await queryMarketAssistant(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    const result = (res.json as any).mock.calls[0][0];
    expect(result.data.reply).toContain("6 أكتوبر");
    expect(result.data.reply).toContain("المنوفية");
    expect(result.data.source).toBe("egypt-fashion-ai-engine");
  });

  it("should process AI virtual try-on with body metrics, skin tone, and complete outfit bundle", async () => {
    const req = {
      body: {
        productTitle: "Town Team Polo",
        productImage: "https://example.com/polo.jpg",
        height: "178",
        weight: "76",
        skinTone: "wheat",
        fitPreference: "regular",
      },
    } as Request;
    const res = createMockResponse();

    await virtualTryOn(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    const callArgs = (res.json as any).mock.calls[0][0];
    expect(callArgs.success).toBe(true);
    expect(callArgs.data.recommendedSize).toBe("L");
    expect(callArgs.data.fitScore).toBeDefined();
    expect(callArgs.data.completeOutfitLook).toHaveLength(3);
    expect(callArgs.data.skinToneHarmony.toneNameAr).toContain("قمحية");
  });

  it("should support slim fit preference and calculate accurate BMI category in virtual try-on", async () => {
    const req = {
      body: {
        productTitle: "Classic Cotton Shirt",
        height: "185",
        weight: "70",
        fitPreference: "slim",
        skinTone: "fair",
      },
    } as Request;
    const res = createMockResponse();

    await virtualTryOn(req, res);

    const callArgs = (res.json as any).mock.calls[0][0];
    expect(callArgs.success).toBe(true);
    expect(callArgs.data.recommendedSize).toBe("M");
    expect(callArgs.data.bodyMetrics.bmiCategory).toContain("متناسق");
    expect(callArgs.data.skinToneHarmony.contrastRating).toContain("98%");
  });

  it("should accurately classify 'Polo Shirt' as men_tshirts (not linen shirt) and record telemetry", async () => {
    vi.spyOn(Product, "find").mockReturnValue({
      populate: vi.fn().mockReturnValue({
        limit: vi.fn().mockResolvedValue([]),
      }),
    } as any);
    vi.spyOn(ObjectRecognition, "create").mockResolvedValue({ _id: "rec-001" } as any);

    const req = {
      body: {
        imageUrl: "https://example.com/polo.jpg",
        categoryHint: "Polo Shirt",
      },
    } as Request;
    const res = createMockResponse();

    await recognizeProductObject(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    const data = (res.json as any).mock.calls[0][0].data;
    expect(data.categorySlug).toBe("men_tshirts");
    expect(data.objectName).toContain("Polo");
    expect(data.embeddingDim).toBe(2048);
    expect(typeof data.inferenceTimeMs).toBe("number");
  });

  it("should detect duplicate products via Cosine Similarity when title matches existing catalog item", async () => {
    vi.spyOn(Product, "find").mockReturnValue({
      select: vi.fn().mockReturnValue({
        limit: vi.fn().mockResolvedValue([
          {
            _id: "prod-dup-1",
            titleAr: "تيشيرت بولو قطن مصري أبيض",
            titleEn: "White Egyptian Cotton Polo",
            category: "men_tshirts",
            brandName: "Town Team",
            price: 550,
            image: "https://example.com/p1.jpg",
          },
        ]),
      }),
    } as any);

    const req = {
      body: {
        title: "تيشيرت بولو قطن مصري أبيض",
        category: "men_tshirts",
      },
    } as Request;
    const res = createMockResponse();

    await checkDuplicateProduct(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    const data = (res.json as any).mock.calls[0][0].data;
    expect(data.hasPotentialDuplicate).toBe(true);
    expect(data.duplicates.length).toBe(1);
    expect(data.duplicates[0].cosineSimilarity).toBeGreaterThanOrEqual(0.85);
  });

  it("should expose valid OpenAPI 3.0.3 documentation covering AI, Admin, Orders & Auth endpoints", () => {
    expect(openApiSpec.openapi).toBe("3.0.3");
    expect(openApiSpec.paths["/ai/model-metrics"]).toBeDefined();
    expect(openApiSpec.paths["/ai/recognize-object"]).toBeDefined();
    expect(openApiSpec.paths["/ai/check-duplicate"]).toBeDefined();
    expect(openApiSpec.paths["/admin/analytics"]).toBeDefined();
    expect(openApiSpec.paths["/orders/{id}/status"]).toBeDefined();
  });

  it("should return real empirical ResNet-50 Fashion-MNIST evaluation metrics via getModelMetrics", async () => {
    const req = {} as Request;
    const res = createMockResponse();

    await getModelMetrics(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    const data = (res.json as any).mock.calls[0][0].data;
    expect(data.evaluated).toBe(true);
    expect(data.model.backbone).toBe("torchvision.models.resnet50");
    expect(data.testMetrics.accuracy).toBeGreaterThan(0.7);
    expect(data.testMetrics.macroF1).toBeGreaterThan(0.7);
    expect(data.visualSimilarityMetrics.embeddingDim).toBe(2048);
    expect(data.perClassMetrics).toHaveLength(10);
  });
});
