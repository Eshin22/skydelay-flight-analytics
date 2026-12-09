"""Compute Spark statistics from the Parquet lake for the dashboard's Spark page -> data/spark_stats.json.

Includes a like-for-like benchmark (file/table -> answer) of Spark vs pandas vs PostgreSQL.
PostgreSQL is included only when PGPASSWORD is set in the environment.
"""
import json, os, pathlib, statistics, sys, time
os.environ.setdefault("PYSPARK_PYTHON", sys.executable)
import pandas as pd
from pyspark.sql import SparkSession, functions as F

ROOT = pathlib.Path(__file__).resolve().parent.parent
LAKE = ROOT / "data" / "lake"
FILES = sorted(str(p) for p in LAKE.glob("month=*/*.parquet"))
OK = lambda c: ~F.col("cancelled") & ~F.col("diverted") & F.col("arr_delay").isNotNull()

def timed(fn, runs=3):
    ts = []
    for _ in range(runs):
        t = time.perf_counter(); fn(); ts.append(time.perf_counter() - t)
    return dict(median_s=round(statistics.median(ts), 3), best_s=round(min(ts), 3), runs=runs)

def main():
    spark = (SparkSession.builder.master("local[*]").appName("flight-stats").config("spark.sql.shuffle.partitions", "16")
             .config("spark.driver.memory", "3g").config("spark.ui.showConsoleProgress", "false").getOrCreate())
    spark.sparkContext.setLogLevel("ERROR")
    read = lambda: spark.read.option("basePath", str(LAKE)).parquet(*FILES)
    df = read().cache(); n = df.count()
    ok = df.filter(OK("x"))
    rec = lambda rows: [r.asDict() for r in rows]
    delay = F.round(100 * F.avg((F.col("arr_delay") >= 15).cast("int")), 2)

    monthly = rec(df.withColumn("month", F.month("flight_date")).filter(OK("x")).groupBy("month")
                  .agg(F.count("*").alias("flights"), delay.alias("delay_pct")).orderBy("month").collect())
    carriers = rec(ok.groupBy("carrier").agg(F.count("*").alias("flights"), delay.alias("delay_pct"),
                   F.round(F.avg("dep_delay"), 1).alias("avg_dep_delay")).orderBy(F.desc("flights")).collect())
    origins = rec(df.groupBy("origin").agg(F.count("*").alias("flights")).orderBy(F.desc("flights")).limit(10).collect())
    b = F.col("arr_delay")
    bucket = (F.when(b < -15, "Very early (>15m)").when(b < 0, "Early").when(b < 15, "On time (<15m late)")
              .when(b < 60, "15-60m late").when(b < 180, "1-3h late").otherwise("3h+ late"))
    order = ["Very early (>15m)", "Early", "On time (<15m late)", "15-60m late", "1-3h late", "3h+ late"]
    dist = {r["bucket"]: r["flights"] for r in rec(ok.groupBy(bucket.alias("bucket")).agg(F.count("*").alias("flights")).collect())}
    distribution = [dict(bucket=k, flights=dist.get(k, 0)) for k in order]
    hourly = rec(ok.filter(F.col("hour").between(0, 23)).groupBy("hour").agg(F.count("*").alias("flights"), delay.alias("delay_pct")).orderBy("hour").collect())

    # ---- benchmark: same question, three engines, each from stored data to answer ----
    def spark_carrier(): read().filter(OK("x")).groupBy("carrier").agg(delay).collect()
    def spark_route(): read().filter(OK("x")).groupBy("origin", "dest").agg(F.count("*").alias("n"), delay).orderBy(F.desc("n")).limit(20).collect()
    def pd_load(): return pd.read_parquet(LAKE, columns=["carrier", "origin", "dest", "arr_delay", "cancelled", "diverted"])
    def pd_carrier():
        d = pd_load(); d = d[~d.cancelled & ~d.diverted & d.arr_delay.notna()]
        d.assign(late=d.arr_delay >= 15).groupby("carrier").late.mean()
    def pd_route():
        d = pd_load(); d = d[~d.cancelled & ~d.diverted & d.arr_delay.notna()]
        g = d.assign(late=d.arr_delay >= 15).groupby(["origin", "dest"]).agg(n=("late", "size"), p=("late", "mean")); g.nlargest(20, "n")
    bench = {"Carrier delay rate": {}, "Top-20 routes": {}}
    bench["Carrier delay rate"]["Spark (local[*])"] = timed(spark_carrier)
    bench["Top-20 routes"]["Spark (local[*])"] = timed(spark_route)
    bench["Carrier delay rate"]["pandas"] = timed(pd_carrier)
    bench["Top-20 routes"]["pandas"] = timed(pd_route)
    pg = False
    if os.environ.get("PGPASSWORD"):
        try:
            sys.path.insert(0, str(ROOT / "src")); import psycopg2; from config import PG
            conn = psycopg2.connect(**PG); cur = conn.cursor()
            q1 = "SELECT carrier, avg((arr_delay>=15)::int) FROM flights WHERE NOT cancelled AND NOT diverted AND arr_delay IS NOT NULL GROUP BY carrier"
            q2 = "SELECT origin, dest, count(*) n, avg((arr_delay>=15)::int) FROM flights WHERE NOT cancelled AND NOT diverted AND arr_delay IS NOT NULL GROUP BY 1,2 ORDER BY n DESC LIMIT 20"
            bench["Carrier delay rate"]["PostgreSQL"] = timed(lambda: (cur.execute(q1), cur.fetchall()))
            bench["Top-20 routes"]["PostgreSQL"] = timed(lambda: (cur.execute(q2), cur.fetchall())); pg = True; conn.close()
        except Exception as e:
            print("PostgreSQL benchmark skipped:", e)
    files_mb = round(sum(os.path.getsize(f) for f in FILES) / 1e6, 1)
    out = dict(generated=time.strftime("%Y-%m-%d %H:%M"), meta=dict(spark_version=spark.version, master=spark.sparkContext.master,
        cores=spark.sparkContext.defaultParallelism, driver_memory="3g", rows=n, parquet_files=len(FILES), parquet_mb=files_mb,
        compression="snappy", partitioned_by="month", columns=len(df.columns), postgres_benchmarked=pg),
        monthly=monthly, carriers=carriers, origins=origins, distribution=distribution, hourly=hourly, benchmark=bench)
    (ROOT / "data" / "spark_stats.json").write_text(json.dumps(out, indent=1, default=str), encoding="utf-8")
    print(json.dumps(dict(meta=out["meta"], benchmark=bench), indent=1))
    spark.stop()

if __name__ == "__main__":
    main()
