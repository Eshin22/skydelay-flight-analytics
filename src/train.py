"""Train a delay classifier (arrival delay >= 15 min) from PostgreSQL data."""
import json, pathlib, joblib, numpy as np, pandas as pd, psycopg2
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import roc_auc_score, accuracy_score, f1_score
from sklearn.model_selection import train_test_split
from config import PG

OUT = pathlib.Path(__file__).resolve().parent.parent / "models"
SQL = """SELECT carrier, origin, dest, EXTRACT(month FROM flight_date)::int AS month,
         EXTRACT(isodow FROM flight_date)::int AS dow, (crs_dep_time/100) AS hour, distance,
         (arr_delay >= 15)::int AS late
         FROM flights TABLESAMPLE SYSTEM (60)
         WHERE NOT cancelled AND NOT diverted AND arr_delay IS NOT NULL AND crs_dep_time IS NOT NULL"""

def main():
    OUT.mkdir(exist_ok=True)
    df = pd.read_sql(SQL, psycopg2.connect(**PG))
    print(f"training rows: {len(df):,}  late rate: {df.late.mean():.3f}")
    for c in ("origin", "dest"):  # HistGradientBoosting allows <=255 categories: keep top 250, group the rest
        top = df[c].value_counts().index[:250]; df[c] = df[c].where(df[c].isin(top), "OTHER")
    cats = {c: sorted(df[c].unique()) for c in ("carrier", "origin", "dest")}
    for c, v in cats.items(): df[c] = pd.Categorical(df[c], categories=v).codes
    X, y = df.drop(columns="late"), df["late"]
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
    mask = [c in cats for c in X.columns]
    clf = HistGradientBoostingClassifier(max_iter=250, learning_rate=0.08, categorical_features=mask,
                                         max_bins=255, early_stopping=True, random_state=42).fit(Xtr, ytr)
    p = clf.predict_proba(Xte)[:, 1]
    base = float(max(yte.mean(), 1 - yte.mean()))
    m = dict(auc=round(roc_auc_score(yte, p), 4), accuracy=round(accuracy_score(yte, p > .5), 4),
             f1=round(f1_score(yte, p > .5), 4), baseline_accuracy=round(base, 4), train_rows=len(Xtr), test_rows=len(Xte))
    print(m)
    joblib.dump(dict(model=clf, cats=cats, features=list(X.columns)), OUT / "delay_model.joblib")
    (OUT / "metrics.json").write_text(json.dumps(m, indent=2))

if __name__ == "__main__":
    main()
