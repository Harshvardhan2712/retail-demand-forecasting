import pandas as pd

df = pd.read_parquet("data/ca1.parquet", columns=["item_id", "date", "sales"])
df = df.sort_values(["item_id", "date"])

# 1. Launch se pehle ke din hatao
df = df[df.groupby("item_id")["sales"].cumsum() > 0]

# 2. Aakhri 28 din = test, baaki = train
cutoff = df["date"].max() - pd.Timedelta(days=28)
train = df[df["date"] <= cutoff]
test = df[df["date"] > cutoff].copy()

# 3. Baseline A: pichhle hafte ka same din
last7 = train[train["date"] > cutoff - pd.Timedelta(days=7)].copy()
last7["wd"] = last7["date"].dt.dayofweek
test["wd"] = test["date"].dt.dayofweek
test = test.merge(last7[["item_id", "wd", "sales"]].rename(columns={"sales": "naive"}),
                  on=["item_id", "wd"], how="left")

# 4. Baseline B: pichhle 28 din ka average
last28 = train[train["date"] > cutoff - pd.Timedelta(days=28)]
avg = last28.groupby("item_id")["sales"].mean().rename("avg28").reset_index()
test = test.merge(avg, on="item_id", how="left").fillna({"naive": 0, "avg28": 0})

# 5. Galti kitni hai
print("test rows:", len(test))
for c in ["naive", "avg28"]:
    err = test["sales"] - test[c]
    print(c, "MAE:", round(err.abs().mean(), 3), "RMSE:", round((err**2).mean() ** 0.5, 3))