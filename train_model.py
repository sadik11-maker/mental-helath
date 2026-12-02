"""
Train the Ordinal Logistic Regression used by the web app and export it to
api/model.json (pure JSON -> the Vercel function needs no ML libraries).

Run:  pip install -r train_requirements.txt
      python train_model.py
"""
import json
import numpy as np
import pandas as pd
from mord import LogisticAT
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, f1_score, mean_absolute_error

SEED = 42
TARGET = "Overall_Satisfaction"

# Survey question -> dataset column. The dataset columns are anonymous (AF1, BF3 ...),
# so this mapping assumes the same order as the questionnaire. Edit it if yours differs.
ITEM_MAP = {
    "Q5": "AF1", "Q6": "AF2", "Q9": "AF5",      # Academic
    "Q10": "BF1", "Q12": "BF3", "Q14": "BF4",   # Behavioral
    "Q15": "TF1", "Q17": "TF3", "Q18": "TF4",   # Technology
    "Q20": "MH1", "Q22": "MH3", "Q25": "MH4",   # Mental health (Q20 = stress, negative item)
}
GROUPS = {"Academic": ["Q5", "Q6", "Q9"],
          "Behavioral": ["Q10", "Q12", "Q14"],
          "Technology": ["Q15", "Q17", "Q18"],
          "Mental health": ["Q20", "Q22", "Q25"]}
LIKERT = [q for g in GROUPS.values() for q in g]
DEMOGRAPHICS = ["Gender", "Age_Group", "Study_Year"]

df = pd.read_csv("data/Primary_Dataset.csv")
df = df.rename(columns={v: k for k, v in ITEM_MAP.items()})
categories = {c: sorted(df[c].unique().tolist()) for c in DEMOGRAPHICS}

def design(frame, mean=None, std=None):
    num = frame[LIKERT].astype(float).to_numpy()
    if mean is None:
        mean, std = num.mean(0), num.std(0)
    num = (num - mean) / std
    cols, names = [num], list(LIKERT)
    for c in DEMOGRAPHICS:
        for cat in categories[c]:
            cols.append((frame[c] == cat).astype(float).to_numpy()[:, None])
            names.append(f"{c}={cat}")
    return np.hstack(cols), names, mean, std

# 70 / 15 / 15 stratified split (same ratios as the notebook)
train, temp = train_test_split(df, test_size=0.30, random_state=SEED, stratify=df[TARGET])
val, test = train_test_split(temp, test_size=0.50, random_state=SEED, stratify=temp[TARGET])

Xtr, names, mean, std = design(train)
Xva, *_ = design(val, mean, std)
Xte, *_ = design(test, mean, std)

best = None
for alpha in [0.01, 0.1, 1, 3, 10]:
    m = LogisticAT(alpha=alpha).fit(Xtr, train[TARGET])
    acc = accuracy_score(val[TARGET], m.predict(Xva))
    if best is None or acc > best[0]:
        best = (acc, alpha)
print("best alpha:", best[1], "val acc:", round(best[0], 4))

# metrics on the held-out test set
m = LogisticAT(alpha=best[1]).fit(np.vstack([Xtr, Xva]), pd.concat([train[TARGET], val[TARGET]]))
pred = m.predict(Xte)
metrics = {
    "test_accuracy": round(accuracy_score(test[TARGET], pred), 4),
    "test_macro_f1": round(f1_score(test[TARGET], pred, average="macro"), 4),
    "test_mae": round(mean_absolute_error(test[TARGET], pred), 4),
    "test_within_one": round(float(np.mean(np.abs(test[TARGET].to_numpy() - pred) <= 1)), 4),
    "n_train": int(len(train) + len(val)), "n_test": int(len(test)),
}
print(metrics)

# final fit on all rows for deployment
Xall, names, mean, std = design(df)
final = LogisticAT(alpha=best[1]).fit(Xall, df[TARGET])

model = {
    "type": "ordinal_logit",
    "classes": [1, 2, 3, 4, 5],
    "labels": ["Very dissatisfied", "Dissatisfied", "Neutral", "Satisfied", "Very satisfied"],
    "features": names,
    "likert": LIKERT,
    "demographics": categories,
    "groups": GROUPS,
    "mean": mean.tolist(),
    "std": std.tolist(),
    "coef": final.coef_.tolist(),
    "theta": final.theta_.tolist(),
    "metrics": metrics,
    "note": "Trained on a synthetic dataset. Not a clinical tool.",
}
with open("api/model.json", "w") as f:
    json.dump(model, f)
print("saved api/model.json")
