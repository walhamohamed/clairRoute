import pandas as pd,numpy as np,joblib,json,sklearn
from pathlib import Path
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder
from sklearn.impute import SimpleImputer
from sklearn.ensemble import ExtraTreesRegressor
from sklearn.metrics import mean_absolute_error
from sklearn.base import clone
# %%
import argparse
parser = argparse.ArgumentParser()
parser.add_argument('clean_csv', type=Path)
parser.add_argument('--output', type=Path, default=Path('artifacts'))
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=True)
source = args.clean_csv
d=pd.read_csv(source,parse_dates=['SnapshotDate'])
energy='Mean Combined Energy (Wh)'
water='Mean Combined Water (Site & Source, mL)'
targets=[energy,water]
d=d.drop_duplicates()
d=d.loc[np.isfinite(d[targets]).all(axis=1) & d[targets].ge(0).all(axis=1)].copy()
dates=np.sort(d.SnapshotDate.unique())
a,b=int(.70*len(dates)),int(.85*len(dates))
train=d[d.SnapshotDate<dates[a]]
valid=d[d.SnapshotDate.between(dates[a],dates[b],inclusive='left')]
test=d[d.SnapshotDate>=dates[b]]
for name,part in [('train',train),('validation',valid),('test',test)]:
    print(name,len(part),part.SnapshotDate.min().date(),part.SnapshotDate.max().date())
    part.to_csv(args.output / (name+'.csv.gz'),index=False,compression={'method':'gzip','compresslevel':1})
# %%
cats=['Model','Host','Hardware','Size']
nums=['Query Length','MedianTokens/s','First AnswerToken (s)','PUE','WUE (Site)','WUE (Source)','GPUs Power Draw','Non-GPUs Power Draw']
features=cats+nums
prep=ColumnTransformer([('categories',OneHotEncoder(handle_unknown='ignore'),cats),('numbers',SimpleImputer(strategy='median',add_indicator=True),nums)])
prototype=make_pipeline(prep,ExtraTreesRegressor(n_estimators=36,min_samples_leaf=2,max_depth=20,n_jobs=2,random_state=42))
keys=['Model','API ID','Host','Query Length']
def reference(history,part):
    latest=history.sort_values('SnapshotDate').groupby(keys,dropna=False).tail(1)
    last=part[keys].merge(latest[keys+targets],on=keys,how='left',validate='many_to_one')[targets]
    fallback=history.groupby('Query Length')[targets].median()
    for col in targets:
        last[col]=last[col].fillna(pd.Series(part['Query Length'].map(fallback[col]).to_numpy(),index=last.index)).fillna(history[col].median())
    return last.to_numpy()
def errors(part,pred):
    return dict(zip(['MAE_Wh','MAE_mL'],mean_absolute_error(part[targets],pred,multioutput='raw_values').tolist()))
metrics={}
for stage,history,part in [('validation',train,valid),('test',pd.concat([train,valid]),test)]:
    model=clone(prototype).fit(history[features],history[targets])
    metrics[stage]={'ExtraTrees':errors(part,model.predict(part[features])),'derniere_valeur':errors(part,reference(history,part))}
print(json.dumps(metrics,indent=2))
joblib.dump(model,args.output / 'modele.joblib',compress=3)
assert np.allclose(joblib.load(args.output / 'modele.joblib').predict(test[features].head()),model.predict(test[features].head()))
