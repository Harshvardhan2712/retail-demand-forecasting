import pandas as pd
import lightgbm as lgb

# 1. Data (train_model.py jaisa hi)
cols = ["item_id", "dept_id", "cat_id", "date", "wm_yr_wk", "sales", "event_name_1", "snap_CA"]
df = pd.read_parquet("data/ca1.parquet", columns=cols)
price = pd.read_csv("data/sell_prices.csv")
price = price[price["store_id"] == "CA_1"].drop(columns="store_id")
df = df.merge(price, on=["item_id", "wm_yr_wk"], how="left")
df = df.sort_values(["item_id", "date"]).reset_index(drop=True)
df = df[df.groupby("item_id")["sales"].cumsum() > 0]
df["weekday"] = df["date"].dt.day_of_week
df["month"] = df["date"].dt.month
df["day"] = df["date"].dt.day
df["event"] = df["event_name_1"].fillna("none").astype("category")
for c in ["item_id", "dept_id", "cat_id"]:
    df[c] = df[c].astype("category")

params = {"objective": "tweedie", "tweedie_variance_power": 1.1, "metric": "rmse",
          "learning_rate": 0.05, "num_leaves": 63, "min_data_in_leaf": 100,
          "feature_fraction": 0.8, "bagging_fraction": 0.8, "bagging_freq": 1,
          "seed": 42, "verbose": -1}
base = ["item_id", "dept_id", "cat_id", "sell_price", "snap_CA", "event", "weekday", "month", "day"]
test_start = df["date"].max() - pd.Timedelta(days=27)
valid_start = test_start - pd.Timedelta(days=28)

# 2. Har hafte ka apna model: hafta 1 ko 7 din purani info, hafta 4 ko 28 din purani
out = []
for week in [1, 2, 3, 4]:
    gap = 7 * week
    d = df.copy()
    d["lag"] = d.groupby("item_id")["sales"].shift(gap)
    d["lag_next"] = d.groupby("item_id")["sales"].shift(gap + 7)
    for w in [7, 28, 90]:
        d[f"mean{w}"] = d.groupby("item_id")["lag"].transform(lambda s: s.rolling(w, min_periods=1).mean())
    feats = base + ["lag", "lag_next", "mean7", "mean28", "mean90"]
    d = d[d["date"] >= "2014-01-01"].dropna(subset=["lag"])

    def part(s):   # us block ka sirf yahi hafta
        a = s + pd.Timedelta(days=7 * (week - 1))
        return d[(d["date"] >= a) & (d["date"] < a + pd.Timedelta(days=7))].copy()

    # 3. Valid se rounds tay karo, phir valid tak ke poore data pe dobara train
    tr = d[d["date"] < valid_start]
    va = part(valid_start)
    m = lgb.train(params, lgb.Dataset(tr[feats], tr["sales"]), 1500,
                  valid_sets=[lgb.Dataset(va[feats], va["sales"])],
                  callbacks=[lgb.early_stopping(50, verbose=False)])
    va["pred"] = m.predict(va[feats])
    full = d[d["date"] < test_start]
    final = lgb.train(params, lgb.Dataset(full[feats], full["sales"]), m.best_iteration)
    te = part(test_start)
    te["pred"] = final.predict(te[feats])
    final.save_model(f"data/model_week{week}.txt")
    out += [va.assign(split="valid"), te.assign(split="test")]
    print(f"week {week} done, rounds = {m.best_iteration}")

r = pd.concat(out)[["item_id", "date", "sales", "pred", "sell_price", "split"]]
r.to_parquet("data/forecast.parquet")
for s in ["valid", "test"]:
    x = r[r["split"] == s]
    e = x["sales"] - x["pred"]
    print(s, "rows:", len(x), "MAE:", round(e.abs().mean(), 3), "RMSE:", round((e**2).mean() ** 0.5, 3))