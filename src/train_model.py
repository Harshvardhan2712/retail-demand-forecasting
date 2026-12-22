import pandas as pd
import lightgbm as lgb

# 1. Data + price jodo
cols = ["item_id", "dept_id", "cat_id", "date", "wm_yr_wk", "sales", "event_name_1", "snap_CA"]
df = pd.read_parquet("data/ca1.parquet", columns=cols)
price = pd.read_csv("data/sell_prices.csv")
price = price[price["store_id"] == "CA_1"].drop(columns="store_id")
df = df.merge(price, on=["item_id", "wm_yr_wk"], how="left")

df = df.sort_values(["item_id", "date"]).reset_index(drop=True)
df = df[df.groupby("item_id")["sales"].cumsum() > 0]   # launch se pehle ke din hatao

# 2. Features: model ko dene wale hints
g = df.groupby("item_id")["sales"]
df["lag28"] = g.shift(28)                                # 28 din pehle ki sale
df["lag35"] = g.shift(35)                                # 35 din pehle
for w in [7, 28, 90]:                                    # purane average
    df[f"mean{w}"] = df.groupby("item_id")["lag28"].transform(lambda s: s.rolling(w, min_periods=1).mean())
df["weekday"] = df["date"].dt.day_of_week
df["month"] = df["date"].dt.month
df["day"] = df["date"].dt.day
df["event"] = df["event_name_1"].fillna("none").astype("category")
for c in ["item_id", "dept_id", "cat_id"]:
    df[c] = df[c].astype("category")

features = ["item_id", "dept_id", "cat_id", "sell_price", "snap_CA", "event", "weekday",
            "month", "day", "lag28", "lag35", "mean7", "mean28", "mean90"]

# 3. Time ke hisaab se baanto: train | valid (28 din) | test (28 din)
end = df["date"].max()
test_start = end - pd.Timedelta(days=27)
valid_start = test_start - pd.Timedelta(days=28)
df = df[df["date"] >= "2014-01-01"].dropna(subset=["lag28"])
train = df[df["date"] < valid_start]
valid = df[(df["date"] >= valid_start) & (df["date"] < test_start)]
test = df[df["date"] >= test_start].copy()

# 4. Model train karo
params = {"objective": "tweedie", "tweedie_variance_power": 1.1, "metric": "rmse",
          "learning_rate": 0.05, "num_leaves": 63, "min_data_in_leaf": 100,
          "feature_fraction": 0.8, "bagging_fraction": 0.8, "bagging_freq": 1,
          "seed": 42, "verbose": -1}
model = lgb.train(params, lgb.Dataset(train[features], train["sales"]), num_boost_round=1500,
                  valid_sets=[lgb.Dataset(valid[features], valid["sales"])],
                  callbacks=[lgb.early_stopping(50), lgb.log_evaluation(100)])

# 5. Result
test["pred"] = model.predict(test[features])
err = test["sales"] - test["pred"]
print("test rows:", len(test))
print("LightGBM MAE:", round(err.abs().mean(), 3), "RMSE:", round((err**2).mean() ** 0.5, 3))
imp = pd.Series(model.feature_importance("gain"), features).sort_values(ascending=False)
print((imp / imp.sum() * 100).round(1).head(6))

model.save_model("data/model.txt")
test[["item_id", "date", "sales", "pred", "sell_price"]].to_parquet("data/forecast.parquet")