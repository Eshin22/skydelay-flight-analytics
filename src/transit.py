"""GTFS journey planner using the Connection Scan Algorithm (earliest arrival, with transfers). Feed-agnostic."""
import pathlib, zipfile
import pandas as pd

TRANSFER_SEC = 90
DAYS = {"weekday": "monday", "saturday": "saturday", "sunday": "sunday"}

def _t(s):  # "HH:MM:SS" (may exceed 24h) -> seconds
    h, m, sec = s.split(":"); return int(h) * 3600 + int(m) * 60 + int(sec)

def fmt(sec): return f"{(sec // 3600) % 24:02d}:{(sec % 3600) // 60:02d}"

class Planner:
    def __init__(self, gtfs_zip, day="weekday"):
        z = zipfile.ZipFile(gtfs_zip); rd = lambda n: pd.read_csv(z.open(n), dtype=str, low_memory=False)
        stops, trips, routes, st, cal = rd("stops.txt"), rd("trips.txt"), rd("routes.txt"), rd("stop_times.txt"), rd("calendar.txt")
        ok = set(cal[cal[DAYS[day]] == "1"].service_id); trips = trips[trips.service_id.isin(ok)]
        st = st[st.trip_id.isin(set(trips.trip_id))].copy(); st["seq"] = st.stop_sequence.astype(int); st = st.sort_values(["trip_id", "seq"])
        parent = {r.stop_id: (r.parent_station if isinstance(r.parent_station, str) and r.parent_station else r.stop_id) for r in stops.itertuples()}
        uf = {}
        def find(x):
            uf.setdefault(x, x)
            while uf[x] != x: uf[x] = uf[uf[x]]; x = uf[x]
            return x
        if "transfers.txt" in z.namelist():  # merge station complexes connected by walking transfers
            for r in rd("transfers.txt").itertuples():
                a, b = parent.get(r.from_stop_id), parent.get(r.to_stop_id)
                if a and b and a != b: uf[find(a)] = find(b)
        parent = {k: find(v) for k, v in parent.items()}
        names = {r.stop_id: r.stop_name for r in stops.itertuples()}
        ll = {r.stop_id: (float(r.stop_lat), float(r.stop_lon)) for r in stops.itertuples()}
        self.names = {p: names.get(p, p) for p in set(parent.values())}; self.coords = {p: ll[p] for p in self.names if p in ll}
        rname = {r.route_id: (getattr(r, "route_short_name", None) or getattr(r, "route_long_name", "")) for r in routes.itertuples()}
        rcol = {r.route_id: "#" + (getattr(r, "route_color", None) or "6366f1") for r in routes.itertuples()}
        t2r = dict(zip(trips.trip_id, trips.route_id))
        st["stn"] = st.stop_id.map(parent); st["dep"] = st.departure_time.map(_t); st["arr"] = st.arrival_time.map(_t)
        nxt = st.groupby("trip_id").shift(-1)
        c = pd.DataFrame({"trip": st.trip_id, "frm": st.stn, "dep": st.dep, "to": nxt.stn, "arr": nxt.arr}).dropna()
        c = c[c.frm != c.to].sort_values("dep")
        self.conn = list(zip(c.dep.astype(int), c.arr.astype(int), c.frm, c.to, c.trip))
        self.route_of = {t: (rname.get(r, r), rcol.get(r, "#6366f1")) for t, r in t2r.items()}

    def stations(self, q="", limit=15):
        q = q.lower(); out = sorted({n for n in self.names.items() if q in n[1].lower()}, key=lambda x: x[1])
        seen, res = set(), []
        for sid, n in out:
            if n not in seen: seen.add(n); res.append({"id": sid, "name": n})
        return res[:limit]

    def journey(self, origin, dest, depart_sec):
        INF = 10 ** 9; earliest = {origin: depart_sec}; boarded = {}; pred = {}
        for i, (dep, arr, frm, to, trip) in enumerate(self.conn):
            if dep < depart_sec: continue
            if dep >= earliest.get(dest, INF): break
            if trip not in boarded and earliest.get(frm, INF) + (0 if frm == origin else TRANSFER_SEC) <= dep: boarded[trip] = i
            if trip in boarded and arr < earliest.get(to, INF): earliest[to] = arr; pred[to] = (boarded[trip], i)
        if dest not in pred: return None
        legs, cur = [], dest
        while cur != origin:
            b, e = pred[cur]; cb, ce = self.conn[b], self.conn[e]; rn, col = self.route_of[cb[4]]
            n_stops = sum(1 for k in range(b, e + 1) if self.conn[k][4] == cb[4])
            legs.append(dict(route=rn, color=col, frm=self.names[cb[2]], to=self.names[ce[3]], dep=fmt(cb[0]), arr=fmt(ce[1]), stops=n_stops,
                             path=[self.coords[cb[2]], self.coords[ce[3]]] if cb[2] in self.coords and ce[3] in self.coords else []))
            cur = cb[2]
        legs.reverse(); return dict(depart=legs[0]['dep'], arrive=fmt(earliest[dest]),
                                    minutes=(earliest[dest] - depart_sec) // 60, transfers=len(legs) - 1, legs=legs)
