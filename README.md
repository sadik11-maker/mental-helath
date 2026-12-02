# Hybrid Learning Check-in (frontend + backend)

Static frontend (`public/`) + Python serverless API (`api/predict.py`) that runs on Vercel.
The model is an Ordinal Logistic Regression trained on `data/Primary_Dataset.csv` and exported to
`api/model.json`. The API does the maths in plain Python, so there are **no dependencies to install on Vercel**.

```
public/index.html, style.css, app.js   -> the UI
api/predict.py                         -> POST /api/predict  (GET = health check)
api/model.json                         -> trained weights
train_model.py                         -> retrain and re-export model.json
local_server.py                        -> run locally without the Vercel CLI
vercel.json                            -> bundles model.json into the function
```

## Run locally (VS Code terminal)
```
python local_server.py        # open http://localhost:3000
```
Python 3.9+ is enough. Or, with the Vercel CLI: `vercel dev`.

## Deploy to Vercel
Option A: CLI
```
npm i -g vercel
vercel login
vercel            # first deploy (preview). Accept the defaults; Framework = Other
vercel --prod     # production
```
Option B: GitHub
1. Push this folder to a GitHub repo.
2. vercel.com > Add New > Project > import the repo > Deploy. No build command, no output directory needed.

## API
POST /api/predict with JSON (Age is a number, Gender may be "Prefer not to say"; Likert answers are 1-5):
```
{"Gender":"Female","Age":22,"Study_Year":"2nd Year",
 "Q5":4,"Q6":4,"Q9":4,"Q10":4,"Q12":3,"Q14":4,"Q15":4,"Q17":4,"Q18":4,"Q20":2,"Q22":4,"Q25":4}
```
Returns the predicted level (1-5), probability for each level, expected score, impact per factor group
(Academic, Behavioral, Technology, Mental health, Background) and the 5 most influential answers.

## Questions used (3 per section)
Academic: Q5, Q6, Q9. Behavioral: Q10, Q12, Q14. Technology: Q15, Q17, Q18. Mental health: Q20, Q22, Q25.
Wording is in `QUESTIONS` in `public/app.js`; codes follow your questionnaire.
To use other questions, change `ITEM_MAP`/`GROUPS` in `train_model.py`, run it, then change `QUESTIONS` in app.js.

## Please note
- Dataset columns are anonymous (AF1, BF3 ...), so Q5 -> AF1 etc. is an assumption based on question order (see `ITEM_MAP`).
  Section F (Engagement & Teaching Quality) and Department are not in the dataset, so the model cannot use them.
- The survey scale line reads "1 2 4 6 7"; the dataset and this app use 1-5.
- The data is synthetic. Held-out test result for this model on the primary dataset: about 59% exact level, 99% within one level.
  The notebook's higher figures (about 82%) are from its Low_Noise scenario.
- It predicts **satisfaction with hybrid learning**, not mental health status. It is not a diagnostic tool.
- Notebook models (XGBoost, CatBoost, etc.) are not used here because they are too heavy for a free Vercel function.
  The notebook's best-performing model family, Ordinal Logistic Regression, is.
