"""
Arab Aura (3ARB AURA) — Real Empirical ResNet-50 Transfer Learning & Evaluation Script
=====================================================================================
Dataset : Official Fashion-MNIST (Zalando Research, 10 classes)
Backbone: torchvision.models.resnet50 (ResNet50_Weights.IMAGENET1K_V2, 2048-d embeddings)
Head    : Linear(2048 -> 512) -> BatchNorm1d -> ReLU -> Dropout(0.3) -> Linear(512 -> 10)
Outputs :
  - artifacts/eval_metrics.json       (Accuracy, Macro P/R/F1, Per-class, Latency, Cosine Retrieval)
  - artifacts/confusion_matrix.png    (10x10 Confusion Matrix heatmap)
  - artifacts/learning_curves.png     (Loss & Accuracy training/validation curves)
  - artifacts/resnet50_fashion_head.pt (Lightweight ~4.2 MB trained classifier head weights)
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Tuple

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader, Subset, TensorDataset
from torchvision import datasets, models, transforms
from torchvision.models import ResNet50_Weights

FASHION_CLASSES_EN = [
    "T-shirt/top",
    "Trouser",
    "Pullover",
    "Dress",
    "Coat",
    "Sandal",
    "Shirt",
    "Sneaker",
    "Bag",
    "Ankle boot",
]

FASHION_CLASSES_AR = [
    "تيشيرت / توب",
    "بنطلون",
    "بلوفر / سويت شيرت",
    "فستان",
    "جاكيت / معطف",
    "صندل",
    "قميص",
    "حذاء رياضي",
    "شنطة / حقيبة",
    "بوت",
]


def build_classifier_head(in_features: int = 2048, num_classes: int = 10) -> nn.Sequential:
    return nn.Sequential(
        nn.Linear(in_features, 512),
        nn.BatchNorm1d(512),
        nn.ReLU(inplace=True),
        nn.Dropout(0.3),
        nn.Linear(512, num_classes),
    )


def stratified_indices(targets: np.ndarray, per_class: int, seed: int = 42) -> List[int]:
    rng = np.random.default_rng(seed)
    indices: List[int] = []
    for cls in range(10):
        cls_idx = np.where(targets == cls)[0]
        chosen = rng.choice(cls_idx, size=min(per_class, len(cls_idx)), replace=False)
        indices.extend(chosen.tolist())
    rng.shuffle(indices)
    return indices


@torch.no_grad()
def extract_resnet50_features(
    backbone: nn.Module,
    dataset: Subset,
    batch_size: int = 32,
    device: str = "cpu",
    label: str = "split",
) -> Tuple[torch.Tensor, torch.Tensor]:
    loader = DataLoader(dataset, batch_size=batch_size, shuffle=False, num_workers=0)
    feats_list: List[torch.Tensor] = []
    labels_list: List[torch.Tensor] = []
    total = len(dataset)
    processed = 0
    t0 = time.perf_counter()

    for images, labels in loader:
        images = images.to(device)
        feats = backbone(images)  # [B, 2048]
        feats_list.append(feats.cpu())
        labels_list.append(labels.cpu())
        processed += images.size(0)
        if processed % (batch_size * 2) == 0 or processed == total:
            elapsed = time.perf_counter() - t0
            rate = processed / max(elapsed, 0.001)
            eta = (total - processed) / max(rate, 0.001)
            print(f"[{label}] Extracted ResNet-50 2048-d features: {processed}/{total} ({elapsed:.1f}s, ETA {eta:.0f}s)", flush=True)

    return torch.cat(feats_list, dim=0), torch.cat(labels_list, dim=0)


def measure_inference_latency(
    backbone: nn.Module,
    head: nn.Module,
    device: str = "cpu",
    warmup: int = 5,
    runs: int = 30,
) -> Dict[str, float]:
    backbone.eval()
    head.eval()
    dummy = torch.randn(1, 3, 224, 224, device=device)

    with torch.no_grad():
        for _ in range(warmup):
            _ = head(backbone(dummy))

        latencies_ms: List[float] = []
        for _ in range(runs):
            t0 = time.perf_counter()
            emb = backbone(dummy)
            _ = head(emb)
            latencies_ms.append((time.perf_counter() - t0) * 1000.0)

    arr = np.array(latencies_ms, dtype=np.float64)
    return {
        "meanMs": round(float(arr.mean()), 2),
        "medianMs": round(float(np.median(arr)), 2),
        "p95Ms": round(float(np.percentile(arr, 95)), 2),
        "minMs": round(float(arr.min()), 2),
        "maxMs": round(float(arr.max()), 2),
        "runs": runs,
    }


def evaluate_cosine_retrieval(
    embeddings: torch.Tensor,
    labels: torch.Tensor,
) -> Dict[str, float]:
    norm_emb = F.normalize(embeddings, p=2, dim=1)
    sim_matrix = torch.mm(norm_emb, norm_emb.t()).numpy()  # [N, N]
    y = labels.numpy()
    n = len(y)

    # Mask out self-similarity diagonal
    np.fill_diagonal(sim_matrix, -2.0)

    same_mask = (y[:, None] == y[None, :])
    np.fill_diagonal(same_mask, False)
    diff_mask = (y[:, None] != y[None, :])

    intra_mean = float(sim_matrix[same_mask].mean())
    inter_mean = float(sim_matrix[diff_mask].mean())

    # Top-1 and Top-5 Visual Search Retrieval Accuracy
    top1_idx = np.argmax(sim_matrix, axis=1)
    top1_acc = float(np.mean(y[top1_idx] == y))

    top5_idx = np.argsort(-sim_matrix, axis=1)[:, :5]
    top5_hits = [int(y[i] in y[top5_idx[i]]) for i in range(n)]
    top5_recall = float(np.mean(top5_hits))

    return {
        "embeddingDim": int(embeddings.shape[1]),
        "meanIntraClassCosine": round(intra_mean, 4),
        "meanInterClassCosine": round(inter_mean, 4),
        "separationMargin": round(intra_mean - inter_mean, 4),
        "top1VisualRetrievalAccuracy": round(top1_acc, 4),
        "top5VisualSearchRecall": round(top5_recall, 4),
        "duplicateDetectionThreshold": 0.92,
    }


def save_confusion_matrix_plot(cm: np.ndarray, out_path: Path, acc: float) -> None:
    fig, ax = plt.subplots(figsize=(10, 8.5), dpi=160)
    cm_norm = cm.astype(np.float64) / np.maximum(cm.sum(axis=1, keepdims=True), 1)

    im = ax.imshow(cm_norm, interpolation="nearest", cmap="Blues", vmin=0.0, vmax=1.0)
    cbar = fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
    cbar.set_label("Normalized Recall Rate", fontsize=10)

    tick_marks = np.arange(len(FASHION_CLASSES_EN))
    ax.set_xticks(tick_marks)
    ax.set_yticks(tick_marks)
    ax.set_xticklabels(FASHION_CLASSES_EN, rotation=40, ha="right", fontsize=9)
    ax.set_yticklabels(FASHION_CLASSES_EN, fontsize=9)

    for i in range(cm.shape[0]):
        for j in range(cm.shape[1]):
            val = cm[i, j]
            pct = cm_norm[i, j] * 100.0
            color = "white" if cm_norm[i, j] > 0.55 else "#0f172a"
            ax.text(
                j,
                i,
                f"{val}\n({pct:.0f}%)",
                ha="center",
                va="center",
                color=color,
                fontsize=7.5,
                fontweight="bold" if i == j else "normal",
            )

    ax.set_title(
        f"Arab Aura — ResNet-50 Transfer Learning Confusion Matrix (Fashion-MNIST)\n"
        f"Test Accuracy: {acc * 100:.2f}% | Backbone: ImageNet1K_V2",
        fontsize=12,
        fontweight="bold",
        pad=14,
    )
    ax.set_ylabel("True Fashion Class", fontsize=11, fontweight="bold")
    ax.set_xlabel("Predicted Fashion Class", fontsize=11, fontweight="bold")
    fig.tight_layout()
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def save_learning_curves_plot(history: Dict[str, List[float]], out_path: Path) -> None:
    epochs = list(range(1, len(history["train_loss"]) + 1))
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4.8), dpi=160)

    ax1.plot(epochs, history["train_loss"], label="Train Loss", color="#2563eb", linewidth=2.2, marker="o", markersize=3.5)
    ax1.plot(epochs, history["val_loss"], label="Validation Loss", color="#e11d48", linewidth=2.2, marker="s", markersize=3.5)
    ax1.set_title("Cross-Entropy Loss (Label Smoothing = 0.1)", fontsize=11, fontweight="bold")
    ax1.set_xlabel("Epoch")
    ax1.set_ylabel("Loss")
    ax1.grid(True, linestyle="--", alpha=0.35)
    ax1.legend()

    ax2.plot(epochs, [a * 100 for a in history["train_acc"]], label="Train Accuracy (%)", color="#059669", linewidth=2.2, marker="o", markersize=3.5)
    ax2.plot(epochs, [a * 100 for a in history["val_acc"]], label="Validation Accuracy (%)", color="#d97706", linewidth=2.2, marker="s", markersize=3.5)
    ax2.set_title("Classification Accuracy (%)", fontsize=11, fontweight="bold")
    ax2.set_xlabel("Epoch")
    ax2.set_ylabel("Accuracy (%)")
    ax2.set_ylim(0, 102)
    ax2.grid(True, linestyle="--", alpha=0.35)
    ax2.legend(loc="lower right")

    fig.suptitle(
        "Arab Aura (3ARB AURA) — ResNet-50 Transfer Learning Curves on Fashion-MNIST",
        fontsize=12.5,
        fontweight="bold",
        y=1.02,
    )
    fig.tight_layout()
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    parser = argparse.ArgumentParser(description="Real ResNet-50 Transfer Learning Evaluation on Fashion-MNIST")
    parser.add_argument("--data-dir", type=str, default="/tmp/fashion-mnist-data")
    parser.add_argument("--artifacts-dir", type=str, default="artifacts")
    parser.add_argument("--backend-copy", type=str, default="")
    parser.add_argument("--train-per-class", type=int, default=200)
    parser.add_argument("--test-per-class", type=int, default=100)
    parser.add_argument("--epochs", type=int, default=25)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    if os.cpu_count():
        torch.set_num_threads(max(1, (os.cpu_count() or 2) // 2))

    device = "cuda" if torch.cuda.is_available() else "cpu"
    artifacts_dir = Path(args.artifacts_dir)
    artifacts_dir.mkdir(parents=True, exist_ok=True)

    print(f"=== Arab Aura Real ResNet-50 Evaluation (device={device}, threads={torch.get_num_threads()}) ===", flush=True)

    transform = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.Grayscale(num_output_channels=3),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])

    train_full = datasets.FashionMNIST(root=args.data_dir, train=True, download=True, transform=transform)
    test_full = datasets.FashionMNIST(root=args.data_dir, train=False, download=True, transform=transform)

    train_idx = stratified_indices(train_full.targets.numpy(), per_class=args.train_per_class, seed=args.seed)
    test_idx = stratified_indices(test_full.targets.numpy(), per_class=args.test_per_class, seed=args.seed + 1)

    train_subset = Subset(train_full, train_idx)
    test_subset = Subset(test_full, test_idx)

    print(f"Loaded official Fashion-MNIST: train_subset={len(train_subset)}, unseen_test_subset={len(test_subset)}", flush=True)

    # Load real pre-trained ResNet-50 (ImageNet1K_V2)
    resnet = models.resnet50(weights=ResNet50_Weights.IMAGENET1K_V2)
    resnet.fc = nn.Identity()  # outputs 2048-d feature vector
    resnet.eval().to(device)
    for p in resnet.parameters():
        p.requires_grad = False

    t_feat_start = time.perf_counter()
    train_feats, train_labels = extract_resnet50_features(resnet, train_subset, batch_size=args.batch_size, device=device, label="Train")
    test_feats, test_labels = extract_resnet50_features(resnet, test_subset, batch_size=args.batch_size, device=device, label="Test")
    feature_extraction_sec = round(time.perf_counter() - t_feat_start, 2)

    # Train/Validation split (85% train / 15% val from train_subset; test_subset remains 100% unseen)
    n_train = len(train_feats)
    n_val = int(0.15 * n_train)
    n_fit = n_train - n_val
    fit_feats, val_feats = train_feats[:n_fit], train_feats[n_fit:]
    fit_labels, val_labels = train_labels[:n_fit], train_labels[n_fit:]

    fit_loader = DataLoader(TensorDataset(fit_feats, fit_labels), batch_size=64, shuffle=True)
    val_loader = DataLoader(TensorDataset(val_feats, val_labels), batch_size=128, shuffle=False)

    head = build_classifier_head(in_features=2048, num_classes=10).to(device)
    criterion = nn.CrossEntropyLoss(label_smoothing=0.1)
    optimizer = torch.optim.AdamW(head.parameters(), lr=args.lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.epochs)

    history: Dict[str, List[float]] = {"train_loss": [], "train_acc": [], "val_loss": [], "val_acc": []}
    best_val_acc = 0.0
    best_state = None

    t_train_start = time.perf_counter()
    for epoch in range(1, args.epochs + 1):
        head.train()
        tr_loss_sum, tr_correct, tr_total = 0.0, 0, 0
        for xb, yb in fit_loader:
            xb, yb = xb.to(device), yb.to(device)
            optimizer.zero_grad()
            logits = head(xb)
            loss = criterion(logits, yb)
            loss.backward()
            optimizer.step()
            tr_loss_sum += loss.item() * xb.size(0)
            tr_correct += (logits.argmax(dim=1) == yb).sum().item()
            tr_total += xb.size(0)

        head.eval()
        va_loss_sum, va_correct, va_total = 0.0, 0, 0
        with torch.no_grad():
            for xb, yb in val_loader:
                xb, yb = xb.to(device), yb.to(device)
                logits = head(xb)
                loss = criterion(logits, yb)
                va_loss_sum += loss.item() * xb.size(0)
                va_correct += (logits.argmax(dim=1) == yb).sum().item()
                va_total += xb.size(0)

        scheduler.step()

        tr_loss = tr_loss_sum / tr_total
        tr_acc = tr_correct / tr_total
        va_loss = va_loss_sum / va_total
        va_acc = va_correct / va_total

        history["train_loss"].append(round(tr_loss, 4))
        history["train_acc"].append(round(tr_acc, 4))
        history["val_loss"].append(round(va_loss, 4))
        history["val_acc"].append(round(va_acc, 4))

        if va_acc >= best_val_acc:
            best_val_acc = va_acc
            best_state = {k: v.cpu().clone() for k, v in head.state_dict().items()}

        if epoch in (1, 5, 10, 15, 20, args.epochs):
            print(
                f"Epoch {epoch:02d}/{args.epochs} | train_loss={tr_loss:.4f} train_acc={tr_acc*100:.2f}% | "
                f"val_loss={va_loss:.4f} val_acc={va_acc*100:.2f}%",
                flush=True,
            )

    head_training_sec = round(time.perf_counter() - t_train_start, 2)

    if best_state is not None:
        head.load_state_dict(best_state)

    # Save lightweight trained classifier head (~4.2 MB)
    head_path = artifacts_dir / "resnet50_fashion_head.pt"
    torch.save(
        {
            "state_dict": head.state_dict(),
            "classes_en": FASHION_CLASSES_EN,
            "classes_ar": FASHION_CLASSES_AR,
            "backbone": "resnet50_IMAGENET1K_V2",
            "embedding_dim": 2048,
        },
        head_path,
    )

    # Final evaluation on 100% UNSEEN official Fashion-MNIST test split
    head.eval()
    with torch.no_grad():
        test_logits = head(test_feats.to(device))
        test_probs = F.softmax(test_logits, dim=1).cpu().numpy()
        y_pred = test_probs.argmax(axis=1)
        y_true = test_labels.numpy()

    acc = float(accuracy_score(y_true, y_pred))
    macro_p = float(precision_score(y_true, y_pred, average="macro", zero_division=0))
    macro_r = float(recall_score(y_true, y_pred, average="macro", zero_division=0))
    macro_f1 = float(f1_score(y_true, y_pred, average="macro", zero_division=0))
    weighted_f1 = float(f1_score(y_true, y_pred, average="weighted", zero_division=0))
    top3_correct = sum(int(y_true[i] in np.argsort(-test_probs[i])[:3]) for i in range(len(y_true)))
    top3_acc = float(top3_correct / len(y_true))

    cm = confusion_matrix(y_true, y_pred, labels=list(range(10)))
    cls_report = classification_report(
        y_true,
        y_pred,
        target_names=FASHION_CLASSES_EN,
        output_dict=True,
        zero_division=0,
    )

    per_class_metrics = []
    for idx, cls_en in enumerate(FASHION_CLASSES_EN):
        row = cls_report[cls_en]
        per_class_metrics.append({
            "classId": idx,
            "labelEn": cls_en,
            "labelAr": FASHION_CLASSES_AR[idx],
            "precision": round(float(row["precision"]), 4),
            "recall": round(float(row["recall"]), 4),
            "f1Score": round(float(row["f1-score"]), 4),
            "support": int(row["support"]),
        })

    # Real single-image CPU inference latency & 2048-d Cosine Similarity retrieval
    print("Measuring real end-to-end single-image ResNet-50 latency (15 passes)...", flush=True)
    latency_stats = measure_inference_latency(resnet, head, device=device, warmup=3, runs=15)
    cosine_stats = evaluate_cosine_retrieval(test_feats, test_labels)

    # Save charts
    cm_path = artifacts_dir / "confusion_matrix.png"
    lc_path = artifacts_dir / "learning_curves.png"
    save_confusion_matrix_plot(cm, cm_path, acc)
    save_learning_curves_plot(history, lc_path)

    metrics_payload = {
        "evaluated": True,
        "evaluatedAt": datetime.now(timezone.utc).isoformat(),
        "model": {
            "name": "ResNet-50 Transfer Learning (Arab Aura Fashion Classifier)",
            "backbone": "torchvision.models.resnet50",
            "pretrainedWeights": "ResNet50_Weights.IMAGENET1K_V2",
            "classifierHead": "Linear(2048->512) -> BatchNorm1d -> ReLU -> Dropout(0.3) -> Linear(512->10)",
            "embeddingDim": 2048,
            "inputResolution": "224x224x3 (RGB, ImageNet mean/std normalized)",
            "pytorchVersion": torch.__version__,
            "device": device,
            "hardware": platform.processor() or platform.machine(),
        },
        "dataset": {
            "name": "Fashion-MNIST (Zalando Research — Official torchvision benchmark)",
            "numClasses": 10,
            "classesEn": FASHION_CLASSES_EN,
            "classesAr": FASHION_CLASSES_AR,
            "trainSamples": n_fit,
            "valSamples": n_val,
            "unseenTestSamples": len(y_true),
            "stratified": True,
        },
        "trainingConfig": {
            "epochs": args.epochs,
            "optimizer": "AdamW",
            "learningRate": args.lr,
            "weightDecay": 1e-4,
            "scheduler": "CosineAnnealingLR",
            "lossFunction": "CrossEntropyLoss(label_smoothing=0.1)",
            "batchSize": 64,
            "featureExtractionSec": feature_extraction_sec,
            "headTrainingSec": head_training_sec,
            "bestValAccuracy": round(best_val_acc, 4),
        },
        "testMetrics": {
            "accuracy": round(acc, 4),
            "accuracyPercent": round(acc * 100.0, 2),
            "top3Accuracy": round(top3_acc, 4),
            "top3AccuracyPercent": round(top3_acc * 100.0, 2),
            "macroPrecision": round(macro_p, 4),
            "macroPrecisionPercent": round(macro_p * 100.0, 2),
            "macroRecall": round(macro_r, 4),
            "macroRecallPercent": round(macro_r * 100.0, 2),
            "macroF1": round(macro_f1, 4),
            "macroF1Percent": round(macro_f1 * 100.0, 2),
            "weightedF1": round(weighted_f1, 4),
        },
        "inferenceLatency": latency_stats,
        "visualSimilarityMetrics": cosine_stats,
        "perClassMetrics": per_class_metrics,
        "confusionMatrix": cm.tolist(),
        "learningCurves": history,
        "artifacts": {
            "metricsJson": "arab-aura-ai-service/artifacts/eval_metrics.json",
            "confusionMatrixPng": "arab-aura-ai-service/artifacts/confusion_matrix.png",
            "learningCurvesPng": "arab-aura-ai-service/artifacts/learning_curves.png",
            "headWeightsPt": "arab-aura-ai-service/artifacts/resnet50_fashion_head.pt",
        },
    }

    metrics_path = artifacts_dir / "eval_metrics.json"
    metrics_path.write_text(json.dumps(metrics_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    if args.backend_copy:
        backend_path = Path(args.backend_copy)
        backend_path.parent.mkdir(parents=True, exist_ok=True)
        backend_path.write_text(json.dumps(metrics_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    print("\n=== EMPIRICAL EVALUATION COMPLETE ===", flush=True)
    print(f"Unseen Test Accuracy : {acc * 100:.2f}% (Top-3: {top3_acc * 100:.2f}%)", flush=True)
    print(f"Macro Precision      : {macro_p * 100:.2f}%", flush=True)
    print(f"Macro Recall         : {macro_r * 100:.2f}%", flush=True)
    print(f"Macro F1-Score       : {macro_f1 * 100:.2f}%", flush=True)
    print(f"CPU Inference Latency: {latency_stats['meanMs']} ms/image (median {latency_stats['medianMs']} ms)", flush=True)
    print(f"Cosine Intra/Inter   : {cosine_stats['meanIntraClassCosine']} vs {cosine_stats['meanInterClassCosine']} (Top-5 Recall: {cosine_stats['top5VisualSearchRecall']*100:.2f}%)", flush=True)
    print(f"Saved artifacts to   : {artifacts_dir.resolve()}", flush=True)


if __name__ == "__main__":
    main()
