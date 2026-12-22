import pandas as pd

# Maan ke chal rahe hain (asli store mein ye number manager dega)
MARGIN = 0.30     # ek unit na bikne pe price ka 30% munafa gaya
HOLDING = 0.02    # ek unit hafte bhar rakhne ka kharcha = price ka 2%
Z = 1.28          # safety stock ka level

# 1. Test ke 28 din ko 4 hafton mein jodo
f = pd.read_parquet("data/forecast.parquet")
f = f[f["split"] == "test"].copy()
f["item_id"] = f["item_id"].astype(str)
start = f["date"].min()
f["week"] = (f["date"] - start).dt.days // 7
wk = f.groupby(["item_id", "week"]).agg(demand=("sales", "sum"), model=("pred", "sum"),
                                        price=("sell_price", "mean")).reset_index()

# 2. Test se pehle ke 12 hafte: average aur utaar-chadhaav
h = pd.read_parquet("data/ca1.parquet", columns=["item_id", "date", "sales"])
h = h[(h["date"] < start) & (h["date"] >= start - pd.Timedelta(days=84))].copy()
h["week"] = (h["date"] - (start - pd.Timedelta(days=84))).dt.days // 7
hw = h.groupby(["item_id", "week"])["sales"].sum().reset_index()
sigma = hw.groupby("item_id")["sales"].std().rename("sigma")
avg = hw[hw["week"] >= 8].groupby("item_id")["sales"].mean().rename("average")
wk = wk.merge(sigma, on="item_id").merge(avg, on="item_id")

# 3. Kitna stock rakhein, aur kitna nuksaan hua
def cost(forecast, z):
    stock = (forecast + z * wk["sigma"]).round()
    short = (wk["demand"] - stock).clip(lower=0)      # grahak khaali haath gaya
    left = (stock - wk["demand"]).clip(lower=0)       # maal bacha reh gaya
    return {"lost_units": short.sum(), "left_units": left.sum(),
            "fill_rate_%": 100 * (1 - short.sum() / wk["demand"].sum()),
            "cost_$": (short * wk["price"] * MARGIN + left * wk["price"] * HOLDING).sum()}

res = pd.DataFrame({
    "average, no safety": cost(wk["average"], 0),
    "average + safety": cost(wk["average"], Z),
    "model + safety": cost(wk["model"], Z)}).T
print(res.round(1))