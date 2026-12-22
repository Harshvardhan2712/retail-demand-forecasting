# Retail demand forecasting and inventory planning

How much of each product should a store keep for next week? Too little and it loses sales. Too much and money sits in unsold stock.

I forecast daily sales for 3,049 Walmart products, turned the forecast into a weekly stock plan, and measured what that plan would have cost. On 28 days the model had never seen, it cut the simulated cost by **7.2%** against a plain 4-week average with the same safety stock.

![Dashboard overview](dashboard.png)

## Results

**Forecast error**, in units per product per day, on 25 April to 22 May 2016:

| Method | MAE | RMSE |
|---|---|---|
| Same day last week | 1.363 | 2.737 |
| 28-day average | 1.174 | 2.347 |
| LightGBM, one model for all 28 days | 1.158 | 2.269 |
| **LightGBM, one model per week** | **1.139** | **2.220** |

**Stock simulation** on the same 28 days:

| Stocking rule | Demand served | Cost |
|---|---|---|
| Average, no safety stock | 78.3% | $30,411 |
| Average + safety stock | 91.8% | $15,088 |
| **Model + safety stock** | **92.6%** | **$14,003** |

Most of the drop from $30,411 comes from safety stock. The model's own share is $1,085.

## The part that went wrong first

My first model beat the average on daily error, but it was no better when I used it to decide weekly stock. The reason was its information. It only looked at sales from 28 or more days ago, while the average used the latest 28 days.

So I trained one model per forecast week. Week 1 can use sales from 7 days ago, and only week 4 has to go back 28 days. That version beat the average on both the validation and the test period.

## How it works

1. **Data:** Walmart M5 sales for store CA_1, January 2011 to May 2016, about 5.9 million rows.
2. **SQL analysis:** five questions in DuckDB. For example, weekend sales are about 40% higher than weekday sales.
3. **Forecast:** LightGBM on past sales, rolling averages, price, events and calendar features. It uses the Tweedie objective because 64% of all product-days have zero sales.
4. **Stock:** `stock = forecast + z × sigma`. Sigma is how much a product's weekly sales jump around, so jumpy products get more safety stock.
5. **Cost:** a missed sale loses 30% of the price, and an unsold unit costs 2% of its price per week.
6. **Dashboard:** an overview, a planner for every product, and sliders to test other costs.

## Run it

Download the [M5 data](https://raw.githubusercontent.com/Nixtla/m5-forecasts/main/datasets/m5.zip) and unzip it into a folder named `data`. Then:

```
pip install pandas pyarrow lightgbm duckdb
python src/prepare_data.py
python src/baseline.py
python src/train_weekly.py
python src/inventory.py
```

The dashboard needs Node.js:

```
cd prototype-antigravity
npm install
npm run build
npm run preview
```

## What is where

| Path | What it does |
|---|---|
| `src/prepare_data.py` | Turns the wide sales file into one row per product per day |
| `notebooks/01_eda.ipynb` | SQL analysis |
| `src/baseline.py` | The two simple baselines |
| `src/train_model.py` | First model, kept to show what went wrong |
| `src/train_weekly.py` | Final model, one per forecast week |
| `src/inventory.py` | Stock levels and the cost of each rule |
| `src/export_json.py` | Data files for the dashboard |
| `prototype-antigravity/` | The dashboard, in React |

## Limits

- The 30% and 2% costs are my assumptions. The data has no costs in it. With the other values I tried, the model's saving stayed between about 3% and 9%.
- This is one store and one 28-day period. I had looked at that period once before I fixed the model, so the final score may be slightly optimistic.
- Recorded sales stand in for demand. Sales lost because a shelf was already empty are not in the data.

## Tools

Python, pandas, DuckDB, LightGBM, React, TypeScript, Vite and Recharts. I used AI coding tools (Claude and Google Antigravity) while building this.
