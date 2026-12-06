"""Construit le catalogue embarqué et les instantanés pour le rejeu hors ligne."""
import argparse, json
from pathlib import Path
import joblib
import pandas as pd

BENCH = {
    "code": "LiveCodeBench (Coding)", "math": "AIME 2025 (Competition Math)",
    "science": "GPQA Diamond (Scientific Reasoning)", "text": "IFBench (Instruction Following)",
    "long": "AA-LCR (Long Context Reasoning)", "vision": "MMMU-Pro (Visual Reasoning)",
    "tools": "𝜏²-Bench Telecom (Agentic Tool Use)"
}
KEY = ["Model", "API ID", "Host", "Query Length"]
TARGETS = ["Mean Combined Energy (Wh)", "Mean Combined Water (Site & Source, mL)"]

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("csv")
    parser.add_argument("--model", default="artifacts/modele.joblib")
    parser.add_argument("--web", type=Path, default=Path("web/catalog.js"))
    parser.add_argument("--replay", type=Path, default=Path("results/replay_input.json"))
    args = parser.parse_args()
    model = joblib.load(args.model)
    data = pd.read_csv(args.csv, parse_dates=["SnapshotDate"]).dropna(subset=TARGETS)
    data = data[data[TARGETS].ge(0).all(axis=1)]
    dates = sorted(data.SnapshotDate.unique())
    test_dates = dates[int(.85 * len(dates)):]
    replay = []
    columns = list(model.feature_names_in_)
    for day in test_dates:
        rows = data.loc[data.SnapshotDate.eq(day)].copy()
        # Certaines clés désignent plusieurs lignes contradictoires le même jour.
        rows = rows.loc[~rows.duplicated(KEY, keep=False)].copy()
        estimates = model.predict(rows[columns])
        rows['wh'], rows['ml'] = estimates.T
        rows = rows.rename(columns=dict(zip(KEY,['model','api','host','tokens'])) |
                          {v:k for k,v in BENCH.items()} | dict(zip(TARGETS,['actualWh','actualMl'])))
        keep=['model','api','host','tokens','wh','ml',*BENCH,'actualWh','actualMl']
        replay.append({'date':pd.Timestamp(day).date().isoformat(),'rows':json.loads(rows[keep].to_json(orient='records', double_precision=10))})
    args.replay.write_text(json.dumps(replay,separators=(',',':')))
    latest = replay[-1]
    live = [{k:v for k,v in row.items() if k not in ['actualWh','actualMl']} for row in latest['rows']]
    args.web.write_text('globalThis.CATALOG = '+json.dumps({'date':latest['date'],'rows':live},ensure_ascii=False)+';\n')
    print(len(test_dates),'dates de test ;',len(live),'configurations candidats au dernier instantané')

if __name__ == '__main__':
    main()
