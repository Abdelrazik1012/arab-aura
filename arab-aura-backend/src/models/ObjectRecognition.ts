// src/models/ObjectRecognition.ts - مطابق لكيان ObjectRecognition في مخطط الفئات (Figure 4.3)
import mongoose, { Document, Schema, Types } from "mongoose";

export interface IObjectRecognition extends Document {
  recognitionId?: number;
  product?: Types.ObjectId;
  user?: Types.ObjectId;
  objectName: string;
  categorySlug?: string;
  confidence: number;
  imageUrl?: string;
  detectedLabels?: string[];
  modelArchitecture?: string;
  engine?: "resnet50-microservice" | "node-catalog-classifier";
  embeddingDim?: number;
  inferenceTimeMs?: number;
  attributes?: Record<string, any>;
  createdAt: Date;
}

const ObjectRecognitionSchema = new Schema<IObjectRecognition>(
  {
    recognitionId: { type: Number, index: true },
    product: { type: Schema.Types.ObjectId, ref: "Product" },
    user: { type: Schema.Types.ObjectId, ref: "User" },
    objectName: { type: String, required: true },
    categorySlug: { type: String },
    confidence: { type: Number, required: true },
    imageUrl: { type: String },
    detectedLabels: { type: [String], default: [] },
    modelArchitecture: { type: String, default: "ResNet-50 (ImageNet Transfer Learning)" },
    engine: {
      type: String,
      enum: ["resnet50-microservice", "node-catalog-classifier"],
      default: "node-catalog-classifier",
    },
    embeddingDim: { type: Number, default: 2048 },
    inferenceTimeMs: { type: Number },
    attributes: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const ObjectRecognition = mongoose.model<IObjectRecognition>(
  "ObjectRecognition",
  ObjectRecognitionSchema
);
export default ObjectRecognition;
