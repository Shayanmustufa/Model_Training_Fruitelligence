# Classifier model evidence integration excerpts

## backend/api_server/main.py at line 308

```python
    checkpoint_path = resolve_checkpoint()
    variety_model = build_model(checkpoint_path, device)
    digest = hashlib.sha256()
    with checkpoint_path.open("rb") as weights:
        for chunk in iter(lambda: weights.read(1024 * 1024), b""):
            digest.update(chunk)
    app_state["model_fingerprint"] = f"sha256:{digest.hexdigest()}"
```

## backend/api_server/main.py at line 528

```python
        "is_date": True,
        "p_date": round(p_date * 100, 2),
        "t_gate": round(t_gate * 100, 2),
        "message": f"Successfully identified {predicted_class} date.",
        "non_date_reason": None,
        "model": {"name": DATE_MODEL_NAME, "version": app_state.get("model_fingerprint")},
    }
```
