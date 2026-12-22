import pandas as pd

# 1. Sirf ek store (CA_1) ki sales
s = pd.read_csv("data/sales_train_evaluation.csv")
s = s[s["store_id"] == "CA_1"]

# 2. Har din ka column -> har din ki row
ids = ["item_id", "dept_id", "cat_id", "store_id", "state_id"]
days = [c for c in s.columns if c.startswith("d_")]
df = s.melt(id_vars=ids, value_vars=days, var_name="d", value_name="sales")

# 3. d_1, d_2 ko asli date se jodna
cal = pd.read_csv("data/calendar.csv", parse_dates=["date"])
cal = cal.sort_values("date").reset_index(drop=True)
cal["d"] = "d_" + (cal.index + 1).astype(str)
df = df.merge(cal, on="d")

# 4. Save
df.to_parquet("data/ca1.parquet")
print(df.shape, round((df["sales"] == 0).mean(), 3))