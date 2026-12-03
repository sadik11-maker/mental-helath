"""
Vercel serverless function:  POST /api/predict
Pure-Python ordinal-logit inference (no numpy / sklearn needed).
The model weights live in model.json (created by train_model.py).
"""
import json
import math
import os
from http.server import BaseHTTPRequestHandler

_MODEL = None

# Extra answers the form offers that were not in the training data.
# They switch that field off (all its dummies = 0) instead of guessing a category.
EXTRA_CATEGORIES = {"Study_Year": ["Retina Admission Student"]}


def load_model():
    global _MODEL
    if _MODEL is None:
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "model.json")
        with open(path, "r", encoding="utf-8") as f:
            _MODEL = json.load(f)
    return _MODEL


def _sigmoid(x):
    if x >= 0:
        return 1.0 / (1.0 + math.exp(-x))
    e = math.exp(x)
    return e / (1.0 + e)


class ValidationError(ValueError):
    pass


def build_vector(payload, m):
    """Turn the form answers into the model's feature vector (named, in order)."""
    values = {}
    for name, mean, std in zip(m["likert"], m["mean"], m["std"]):
        raw = payload.get(name)
        try:
            raw = int(raw)
        except (TypeError, ValueError):
            raise ValidationError(f"{name} must be a number from 1 to 5.")
        if not 1 <= raw <= 5:
            raise ValidationError(f"{name} must be a number from 1 to 5.")
        values[name] = (raw - mean) / std
    for col, cats in m["demographics"].items():
        chosen = payload.get(col)
        extras = EXTRA_CATEGORIES.get(col, [])
        if chosen not in cats and chosen not in extras:
            raise ValidationError(f"{col} must be one of: {', '.join(cats + extras)}.")
        for cat in cats:
            values[f"{col}={cat}"] = 1.0 if cat == chosen else 0.0
    return values


def normalize(payload):
    """Accept survey-style answers: Age as a number, 'Prefer not to say' for gender."""
    p = dict(payload)
    if p.get("Gender") == "Prefer not to say":
        p["Gender"] = "Other"
    if "Age" in p and "Age_Group" not in p:
        try:
            age = int(p["Age"])
        except (TypeError, ValueError):
            raise ValidationError("Age must be a whole number.")
        if not 16 <= age <= 80:
            raise ValidationError("Age must be between 16 and 80.")
        p["Age_Group"] = "18-20" if age <= 20 else "21-23" if age <= 23 else "24-26" if age <= 26 else "27+"
    return p


def predict(payload):
    m = load_model()
    payload = normalize(payload)
    values = build_vector(payload, m)
    notes = []
    if payload.get("Study_Year") in EXTRA_CATEGORIES["Study_Year"]:
        notes.append("Retina Admission Students are not in the training data, so academic year was left out of your result.")

    contrib = {f: w * values[f] for f, w in zip(m["features"], m["coef"])}
    score = sum(contrib.values())

    cum = [_sigmoid(t - score) for t in m["theta"]] + [1.0]
    probs, prev = [], 0.0
    for c in cum:
        probs.append(max(c - prev, 0.0))
        prev = c
    total = sum(probs)
    probs = [p / total for p in probs]

    best = max(range(len(probs)), key=lambda i: probs[i])
    expected = sum((i + 1) * p for i, p in enumerate(probs))

    # Group contributions. Likert items are centred on the dataset average,
    # so +ve = pushes satisfaction up relative to an average respondent.
    groups = []
    used = set()
    for gname, items in m["groups"].items():
        groups.append({"group": gname, "items": items, "impact": sum(contrib[i] for i in items)})
        used.update(items)
    background = [f for f in m["features"] if f not in used]
    groups.append({"group": "Background", "items": [],
                   "impact": sum(contrib[f] for f in background)})

    items = sorted(({"item": i, "impact": contrib[i]} for i in m["likert"]),
                   key=lambda d: abs(d["impact"]), reverse=True)[:5]

    return {
        "level": m["classes"][best],
        "label": m["labels"][best],
        "probabilities": [{"level": m["classes"][i], "label": m["labels"][i],
                           "probability": round(p, 4)} for i, p in enumerate(probs)],
        "expected_score": round(expected, 3),
        "groups": [{**g, "impact": round(g["impact"], 3)} for g in groups],
        "top_items": [{**d, "impact": round(d["impact"], 3)} for d in items],
        "model": {"name": "Ordinal logistic regression", **m["metrics"]},
        "comparison": m.get("comparison", []),
        "notes": notes,
        "disclaimer": "Not a clinical tool.",
    }


class handler(BaseHTTPRequestHandler):
    def _send(self, status, body):
        data = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self._send(204, {})

    def do_GET(self):
        m = load_model()
        self._send(200, {"status": "ok", "metrics": m["metrics"],
                         "demographics": m["demographics"]})

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
            payload = json.loads(self.rfile.read(length) or b"{}")
            if not isinstance(payload, dict):
                raise ValidationError("Send a JSON object.")
            self._send(200, predict(payload))
        except ValidationError as e:
            self._send(400, {"error": str(e)})
        except json.JSONDecodeError:
            self._send(400, {"error": "Request body is not valid JSON."})
        except Exception:
            self._send(500, {"error": "Something went wrong on the server."})
