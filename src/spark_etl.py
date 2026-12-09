"""PySpark ETL: BTS CSV -> cleaned, partitioned Parquet data lake + Spark SQL aggregates (+ timing vs pandas)."""
import glob, json, os, pathlib, shutil, time, zipfile
import pyarrow as pa, pyarrow.parquet as pq
os.environ.setdefault("PYSPARK_PYTHON", __import__("sys").executable)
from pyspark.sql import SparkSession, functions as F

ROOT = pathlib.Path(__file__).resolve().parent.parent
CSV, LAKE = ROOT / "data" / "csv", ROOT / "data" / "lake"

def extract():
    CSV.mkdir(parents=True, exist_ok=True)
    for z in sorted(glob.glob(str(ROOT / "data" / "bts_*.zip"))):
        zf = zipfile.ZipFile(z); name = zf.namelist()[0]; out = CSV / (pathlib.Path(z).stem + ".csv")
        if not out.exists(): out.write_bytes(zf.read(name))

def main():
    extract()
    spark = (SparkSession.builder.master("local[*]").appName("flight-etl").config("spark.sql.shuffle.partitions", "16")
             .config("spark.driver.memory", "3g").config("spark.ui.showConsoleProgress", "false").getOrCreate())
    spark.sparkContext.setLogLevel("ERROR")
    t = time.time()
    fd = F.to_date("FlightDate")  # one select with aliases: Spark column names are case-insensitive (Cancelled vs cancelled)
    df = (spark.read.option("header", True).csv(sorted(str(p) for p in CSV.glob("*.csv")))  # explicit list: globbing needs winutils on Windows
          .select(fd.alias("flight_date"), F.month(fd).alias("month"), F.col("Reporting_Airline").alias("carrier"),
                  F.col("Origin").alias("origin"), F.col("Dest").alias("dest"), (F.col("CRSDepTime").cast("int") / 100).cast("int").alias("hour"),
                  F.col("DepDelay").cast("float").alias("dep_delay"), F.col("ArrDelay").cast("float").alias("arr_delay"),
                  F.col("Distance").cast("float").alias("distance"), (F.col("Cancelled").cast("float") == 1).alias("cancelled"),
                  (F.col("Diverted").cast("float") == 1).alias("diverted"))
          .dropna(subset=["flight_date", "carrier"]))
    # Spark's local Parquet writer needs Hadoop's Windows binaries (winutils); write each month with pyarrow instead.
    shutil.rmtree(LAKE, ignore_errors=True)
    df = df.cache()
    for m in range(1, 13):
        part = df.filter(F.col("month") == m)
        pdf = part.toPandas()
        if pdf.empty: continue
        d = LAKE / f"month={m}"; d.mkdir(parents=True, exist_ok=True)
        pq.write_table(pa.Table.from_pandas(pdf.drop(columns=["month"]), preserve_index=False), d / "part-0.parquet", compression="snappy")
        print(f"  wrote month {m}: {len(pdf):,} rows", flush=True)
    t_etl = time.time() - t
    lake = spark.read.option("basePath", str(LAKE)).parquet(*sorted(str(p) for p in LAKE.glob("month=*/*.parquet"))); n = lake.count()
    t = time.time()
    agg = (lake.filter(~F.col("cancelled") & ~F.col("diverted") & F.col("arr_delay").isNotNull()).groupBy("carrier")
           .agg(F.count("*").alias("flights"), F.round(100 * F.avg((F.col("arr_delay") >= 15).cast("int")), 2).alias("delay_pct")).orderBy("carrier"))
    rows = agg.collect(); t_agg = time.time() - t
    print(f"rows in lake: {n:,}\nETL (CSV -> partitioned Parquet): {t_etl:.1f}s\nSpark aggregation on Parquet: {t_agg:.2f}s")
    for r in rows[:5]: print(f"  {r['carrier']}: {r['flights']:,} flights, {r['delay_pct']}% delayed")
    (ROOT / "data").mkdir(exist_ok=True)
    (ROOT / "data" / "spark_carrier_stats.json").write_text(json.dumps([r.asDict() for r in rows], indent=1))
    spark.stop()

if __name__ == "__main__":
    main()
