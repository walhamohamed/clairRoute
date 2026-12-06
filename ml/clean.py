"""Nettoyage du CSV officiel sans imputation des scores de qualité."""
import argparse
from pathlib import Path
import pandas as pd

parser = argparse.ArgumentParser()
parser.add_argument("source", type=Path)
parser.add_argument("destination", type=Path)
args = parser.parse_args()
data = pd.read_csv(args.source, dtype=str, na_values=["--"])
data = data.dropna(axis="columns", how="all")
categories = {"Model", "API ID", "Company", "Size", "Hardware", "Host", "length", "ContextWindow"}
for column in data:
    values = data[column].str.strip()
    if column == "SnapshotDate":
        data[column] = pd.to_datetime(values, format="%m/%d/%Y")
    elif column in categories:
        data[column] = values
    else:
        values = values.str.replace("−", "-", regex=False).str.replace(",", "", regex=False)
        if values.str.endswith("%").any():
            if not values.dropna().str.endswith("%").all():
                raise ValueError(f"Unités hétérogènes dans {column}")
            values = values.str.rstrip("%")
        data[column] = pd.to_numeric(values, errors="raise")
data = data.drop_duplicates().sort_values(["SnapshotDate", "Model", "Query Length"])
args.destination.parent.mkdir(parents=True, exist_ok=True)
data.to_csv(args.destination, index=False)
print(f"{len(data)} observations, {data.shape[1]} colonnes")
