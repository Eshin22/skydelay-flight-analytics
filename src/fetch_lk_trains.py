"""Fetch direct-train schedules for the popular Sri Lanka routes linked on trainschedule.lk's homepage.

Polite by design: ~12 plain page requests, 2 s apart, a descriptive User-Agent. Output goes to data/lk/ (git-ignored);
the data belongs to trainschedule.lk and must not be committed or redistributed.
"""
import json, pathlib, re, time
import requests

BASE = "https://trainschedule.lk"
OUT = pathlib.Path(__file__).resolve().parent.parent / "data" / "lk" / "trains.json"
UA = {"User-Agent": "student-project-schedule-viewer/1.0 (low volume, personal use)"}
ROW = re.compile(r"(\d\d:\d\d [AP]M) (\d\d:\d\d [AP]M) ((?:\d+h)?(?: ?\d+m)?) (.+?) (\d{3,5}) ((?:Semi )?[A-Za-z ]+?)(?= \d\d:\d\d [AP]M|\s+Also Check|\s+Trip Overview)")

def text(html):
    t = re.sub(r"<script.*?</script>|<style.*?</style>|<[^>]+>", " ", html, flags=re.S); return re.sub(r"\s+", " ", t)

def main():
    pat = r'href="(/schedule/[^"/]+/[a-z0-9-]+-train-timetable)"'; links = set()
    for page in ("/", "/popular-train-journeys"):  # pages that list route links
        links |= set(re.findall(pat, requests.get(BASE + page, headers=UA, timeout=30).text)); time.sleep(2)
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    routes = old.get("routes", {}); have = {v["source"] for v in routes.values()}   # skip pages already fetched
    for path in sorted(links):
        if BASE + path in have: continue
        time.sleep(2); r = requests.get(BASE + path, headers=UA, timeout=30)
        if r.status_code != 200: continue
        t = text(r.text); m = re.search(r"\) ([A-Z][\w .'-]+?) to ([A-Z][\w .'-]+?) (\d{4}-\d\d-\d\d)", t) or re.search(r"([A-Z][\w .'-]+?) to ([A-Z][\w .'-]+?) \d{4}-", t)
        title = re.search(r"^(.*?) Train Time Table", t); name = title.group(1) if title else path
        trains = [dict(dep=a, arr=b, duration=d.strip(), ends_at=e, number=n, type=ty.strip()) for a, b, d, e, n, ty in ROW.findall(t)]
        fares = dict(re.findall(r"(\dnd|\drd|\dst) Class Rs\. ([\d.,]+)", t)); km = re.search(r"Distance between stations: ([\d.]+) km", t)
        if trains: routes[name] = dict(source=BASE + path, trains=trains, fares=fares, km=float(km.group(1)) if km else None)
        print(f"{name}: {len(trains)} trains")
    OUT.write_text(json.dumps(dict(source="trainschedule.lk", fetched=time.strftime("%Y-%m-%d"), routes=routes), indent=1), encoding="utf-8")

if __name__ == "__main__":
    main()
