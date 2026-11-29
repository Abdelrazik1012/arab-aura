"""
Reproducible ResNet-50 Transfer Learning Training & Evaluation Script
Aligned with Graduation Project Book Section 3.4.2:
- Pre-trained ResNet-50 backbone on ImageNet (IMAGENET1K_V2)
- Supports DeepFashion (ImageFolder) or Fashion-MNIST (auto-downloaded)
- Evaluates Accuracy, Macro Precision, Macro Recall, Macro F1-Score, and Inference Latency (ms/image)
- Saves best checkpoint to artifacts/resnet50_fashion_best.pt & metrics to artifacts/eval_metrics.json

Usage:
  python -m app.train --dataset fashion_mnist --epochs 10 --batch-size 32
  python -m app.train --dataset deepfashion --data-dir ./data/deepfashion --epochs 10 --batch-size 32
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import torch
import torch.nn as nn
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
from torch.utils.data import DataLoader
from torchvision import datasets, transforms

from app.model import ARTIFACTS_DIR, DEFAULT_METRICS_PATH, DEFAULT_WEIGHTS_PATH, FashionResNet50


def build_dataloaders(dataset_name: str, data_dir: Path, batch_size: int):
    train_tf = transforms.Compose(
        [
            transforms.Resize((224, 224)),
            transforms.RandomHorizontalFlip(p=0.5),
            transforms.ColorJitter(brightness=0.15, contrast=0.15, saturation=0.1),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ]
    )
    val_tf = transforms.Compose(
        [
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ]
    )

    if dataset_name == "deepfashion":
        train_ds = datasets.ImageFolder(root=str(data_dir / "train"), transform=train_tf)
        val_ds = datasets.ImageFolder(root=str(data_dir / "val"), transform=val_tf)
        class_names = train_ds.classes
    else:
        # Fashion-MNIST: 60,000 train + 10,000 test images across 10 fashion categories (converted to 3-channel RGB)
        rgb_train_tf = transforms.Compose([transforms.Grayscale(num_output_channels=3), train_tf])
        rgb_val_tf = transforms.Compose([transforms.Grayscale(num_output_channels=3), val_tf])
        train_ds = datasets.FashionMNIST(root=str(data_dir), train=True, download=True, transform=rgb_train_tf)
        val_ds = datasets.FashionMNIST(root=str(data_dir), train=False, download=True, transform=rgb_val_tf)
        class_names = list(train_ds.classes)

    train_loader = DataLoader(train_ds, batch_size=batch_size, shuffle=True, num_workers=2, pin_memory=True)
    val_loader = DataLoader(val_ds, batch_size=batch_size, shuffle=False, num_workers=2, pin_memory=True)
    return train_loader, val_loader, class_names, len(train_ds), len(val_ds)


def evaluate(model: nn.Module, val_loader: DataLoader, device: str):
    model.eval()
    all_preds, all_labels = [], []
    total_images = 0
    t0 = time.perf_counter()

    with torch.no_grad():
        for images, labels in val_loader:
            images = images.to(device)
            logits, _ = model(images)
            preds = torch.argmax(logits, dim=1).cpu().tolist()
            all_preds.extend(preds)
            all_labels.extend(labels.tolist())
            total_images += len(labels)

    total_time_ms = (time.perf_counter() - t0) * 1000
    avg_latency_ms = total_time_ms / max(total_images, 1)

    return {
        "accuracy": round(float(accuracy_score(all_labels, all_preds)), 4),
        "precisionMacro": round(float(precision_score(all_labels, all_preds, average="macro", zero_division=0)), 4),
        "recallMacro": round(float(recall_score(all_labels, all_preds, average="macro", zero_division=0)), 4),
        "f1Macro": round(float(f1_score(all_labels, all_preds, average="macro", zero_division=0)), 4),
        "avgInferenceLatencyMs": round(avg_latency_ms, 2),
        "evaluatedSamples": total_images,
    }


def main():
    parser = argparse.ArgumentParser(description="Train ResNet-50 Fashion Classifier for Arab Aura")
    parser.add_argument("--dataset", choices=["fashion_mnist", "deepfashion"], default="fashion_mnist")
    parser.add_argument("--data-dir", type=Path, default=Path("./data"))
    parser.add_argument("--epochs", type=int, default=10)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--lr", type=float, default=1e-4)
    args = parser.parse_args()

    device = "cuda" if torch.cuda.is_available() else "cpu"
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    train_loader, val_loader, class_names, train_count, val_count = build_dataloaders(
        args.dataset, args.data_dir, args.batch_size
    )

    model = FashionResNet50(num_classes=len(class_names), pretrained=True).to(device)
    criterion = nn.CrossEntropyLoss(label_smoothing=0.1)
    optimizer = torch.optim.AdamW(
        filter(lambda p: p.requires_grad, model.parameters()),
        lr=args.lr,
        weight_decay=1e-4,
    )
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.epochs)

    best_acc = 0.0
    best_metrics = {}

    for epoch in range(1, args.epochs + 1):
        model.train()
        running_loss = 0.0
        for images, labels in train_loader:
            images, labels = images.to(device), labels.to(device)
            optimizer.zero_grad()
            logits, _ = model(images)
            loss = criterion(logits, labels)
            loss.backward()
            optimizer.step()
            running_loss += loss.item()
        scheduler.step()

        metrics = evaluate(model, val_loader, device)
        print(
            f"[Epoch {epoch}/{args.epochs}] loss={running_loss / len(train_loader):.4f} "
            f"acc={metrics['accuracy']:.4f} prec={metrics['precisionMacro']:.4f} "
            f"rec={metrics['recallMacro']:.4f} latency={metrics['avgInferenceLatencyMs']}ms"
        )

        if metrics["accuracy"] >= best_acc:
            best_acc = metrics["accuracy"]
            best_metrics = metrics
            torch.save(model.state_dict(), DEFAULT_WEIGHTS_PATH)

    summary = {
        "status": "trained_and_evaluated",
        "architecture": "ResNet-50 (ImageNet Transfer Learning)",
        "dataset": args.dataset,
        "trainSamples": train_count,
        "valSamples": val_count,
        "numClasses": len(class_names),
        "classes": class_names,
        "device": device,
        "trainingHyperparameters": {
            "optimizer": "AdamW",
            "learningRate": args.lr,
            "weightDecay": 1e-4,
            "scheduler": "CosineAnnealingLR",
            "loss": "CrossEntropyLoss(label_smoothing=0.1)",
            "batchSize": args.batch_size,
            "epochs": args.epochs,
            "inputSize": "224x224 RGB",
        },
        "evaluationMetrics": best_metrics,
    }
    DEFAULT_METRICS_PATH.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"Saved best ResNet-50 checkpoint to {DEFAULT_WEIGHTS_PATH} and metrics to {DEFAULT_METRICS_PATH}")


if __name__ == "__main__":
    main()
