"""PySpark ETL: BTS CSV -> cleaned, partitioned Parquet data lake + Spark SQL aggregates (+ timing vs pandas)."""
import glob, os, pathlib, time, zipfile
os.environ.setdefault("PYSPARK_PYTHON", __import__("sys").executable)
from pyspark.sql import SparkSession, functions as F

ROOT = pathlib.Path(__file__).resolve().parent.parent
CSV, LAKE = ROOT / "data" / "csv", ROOT / "data" / "lake"
KEEP = ["FlightDate", "Reporting_Airline", "Origin", "Dest", "CRSDepTime", "DepDelay", "ArrDelay", "Cancelled", "Diverted", "Distance"]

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
    df = (spark.read.option("header", True).csv(str(CSV / "*.csv")).select(*KEEP)
          .withColumn("flight_date", F.to_date("FlightDate")).withColumn("month", F.month("flight_date"))
          .withColumn("dep_delay", F.col("DepDelay").cast("float")).withColumn("arr_delay", F.col("ArrDelay").cast("float"))
          .withColumn("distance", F.col("Distance").cast("float")).withColumn("cancelled", F.col("Cancelled").cast("float") == 1)
          .withColumn("diverted", F.col("Diverted").cast("float") == 1).withColumn("hour", (F.col("CRSDepTime").cast("int") / 100).cast("int"))
          .withColumnRenamed("Reporting_Airline", "carrier").withColumnRenamed("Origin", "origin").withColumnRenamed("Dest", "dest")
          .drop("FlightDate", "DepDelay", "ArrDelay", "Distance", "Cancelled", "Diverted", "CRSDepTime").dropna(subset=["flight_date", "carrier"]))
    df.write.mode("overwrite").partitionBy("month").parquet(str(LAKE))
    t_etl = time.time() - t
    lake = spark.read.parquet(str(LAKE)); n = lake.count()
    t = time.time()
    agg = (lake.filter(~F.col("cancelled") & ~F.col("diverted") & F.col("arr_delay").isNotNull()).groupBy("carrier")
           .agg(F.count("*").alias("flights"), F.round(100 * F.avg((F.col("arr_delay") >= 15).cast("int")), 2).alias("delay_pct")).orderBy("carrier"))
    rows = agg.collect(); t_agg = time.time() - t
    print(f"rows in lake: {n:,}\nETL (CSV -> partitioned Parquet): {t_etl:.1f}s\nSpark aggregation on Parquet: {t_agg:.2f}s")
    for r in rows[:5]: print(f"  {r['carrier']}: {r['flights']:,} flights, {r['delay_pct']}% delayed")
    agg.coalesce(1).write.mode("overwrite").json(str(ROOT / "data" / "spark_carrier_stats"))
    spark.stop()

if __name__ == "__main__":
    main()
