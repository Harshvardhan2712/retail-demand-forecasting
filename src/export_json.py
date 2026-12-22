"""Frontend ke liye JSON files: web_data/summary.json aur web_data/products.json"""
import json
import os
import pandas as pd

MARGIN, HOLDING, Z = 0.30, 0.02, 1.28     # inventory.py jaise hi (assumed costs)

f = pd.read_parquet("data/forecast.parquet")
f = f[f["split"] == "test"].copy()
f["item_id"] = f["item_id"].astype(str)
start = f["date"].min()

d = pd.read_parquet("data/ca1.parquet", columns=["item_id", "cat_id", "date", "sales"])
hist = d[(d["date"] < start) & (d["date"] >= start - pd.Timedelta(days=84))].copy()

# Weekly hisaab
f["week"] = (f["date"] - start).dt.days // 7 + 1
wk = f.groupby(["item_id", "week"]).agg(demand=("sales", "sum"), model=("pred", "sum"),
                                        price=("sell_price", "mean")).reset_index()
hist["week"] = (hist["date"] - (start - pd.Timedelta(days=84))).dt.days // 7
hw = hist.groupby(["item_id", "week"])["sales"].sum().reset_index()
wk = wk.merge(hw.groupby("item_id")["sales"].std().rename("sigma"), on="item_id")
wk = wk.merge(hw[hw["week"] >= 8].groupby("item_id")["sales"].mean().rename("average"), on="item_id")


def rule(forecast, z):
    stock = (wk[forecast] + z * wk["sigma"]).round()
    short = (wk["demand"] - stock).clip(lower=0)
    left = (stock - wk["demand"]).clip(lower=0)
    cost = short * wk["price"] * MARGIN + left * wk["price"] * HOLDING
    return stock, {"cost": round(cost.sum(), 1), "lost_units": int(short.sum()),
                   "left_units": int(left.sum()),
                   "demand_served_pct": round(100 * (1 - short.sum() / wk["demand"].sum()), 1)}


_, none = rule("average", 0)
_, avg = rule("average", Z)
wk["stock"], model = rule("model", Z)

err = f["sales"] - f["pred"]
store = f.groupby("date")[["sales", "pred"]].sum()
summary = {
    "store": "CA_1", "products": int(f["item_id"].nunique()),
    "test_start": str(start.date()), "test_end": str(f["date"].max().date()),
    "mae": round(err.abs().mean(), 3), "rmse": round((err**2).mean() ** 0.5, 3),
    "assumptions": {"margin": MARGIN, "weekly_holding": HOLDING, "z": Z},
    "rules": {"average_no_safety": none, "average_safety": avg, "model_safety": model},
    "store_daily": {"dates": [str(x.date()) for x in store.index],
                    "actual": store["sales"].astype(int).tolist(),
                    "forecast": store["pred"].round(1).tolist()}}

history = hist.sort_values("date").groupby("item_id")["sales"].apply(lambda s: s.astype(int).tolist())
fs = f.sort_values("date").groupby("item_id")
actual = fs["sales"].apply(lambda s: s.astype(int).tolist())
pred = fs["pred"].apply(lambda s: s.round(2).tolist())
cat = d.drop_duplicates("item_id").set_index("item_id")["cat_id"]
products = []
for item, w in wk.sort_values("week").groupby("item_id"):
    products.append({
        "id": item, "category": cat[item], "history": history[item], "actual": actual[item],
        "forecast": pred[item], "sigma": round(w["sigma"].iloc[0], 3), "average": round(w["average"].iloc[0], 3),
        "weeks": [{"forecast": round(r.model, 1), "stock": int(r.stock), "sold": int(r.demand),
                   "price": round(r.price, 2)} for r in w.itertuples()]})

os.makedirs("web_data", exist_ok=True)
for name, obj in [("summary", summary), ("products", products)]:
    with open(f"web_data/{name}.json", "w") as fp:
        json.dump(obj, fp, separators=(",", ":"), allow_nan=False)
print("products:", len(products), "| cost:", summary["rules"]["model_safety"]["cost"])
