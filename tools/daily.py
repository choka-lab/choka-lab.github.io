"""釣果ラボ：今日の堤防情報を毎朝つくる（GitHub Actions から毎朝 4:30 に動く）

  python tools/daily.py            → kyou.html・daily/<日付>.html・daily/index.html・data/today.json・index.html の「今日の堤防情報」欄
  python tools/daily.py 2026-12-01 → 日付を指定（確かめ用。データは今日から先の予報）

判定のしかたは forecast.js の analyze() と同じ（点数・◎○△×のしきい値をそろえている）。
forecast.js の判定を変えたら、こちらの analyze() も同じように直すこと。
気象・海況データ：Open-Meteo.com（CC BY 4.0）
"""
import datetime as dt
import html
import json
import math
import re
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JST = dt.timezone(dt.timedelta(hours=9))

# ---------------------------------------------------------------- forecast.js から地点と狙いを読む
SRC = (ROOT / "forecast.js").read_text(encoding="utf-8")
SPOTS = [(m.group(1), float(m.group(2)), float(m.group(3)))
         for m in re.finditer(r'\["([^"]+)",\s*([\d.]+),\s*([\d.]+)\]', SRC.split("const SPOTS")[1].split("];")[0])]
PREF_ORDER = re.search(r"const PREF_ORDER = \[(.*?)\];", SRC).group(1).replace('"', "").split(",")
FISH = []
for m in re.finditer(r'\{name:"([^"]+)",\s*w:\{am:([\d.]+), day:([\d.]+), pm:([\d.]+), night:([\d.]+)\}, wind:([\d.]+), wave:([\d.]+)', SRC):
    FISH.append(dict(name=m.group(1), w=dict(am=float(m.group(2)), day=float(m.group(3)), pm=float(m.group(4)),
                                              night=float(m.group(5))), wind=float(m.group(6)), wave=float(m.group(7))))
assert len(SPOTS) >= 40 and len(FISH) == 6, (len(SPOTS), len(FISH))

SLOTS = [("am", "朝まずめ"), ("day", "日中"), ("pm", "夕まずめ"), ("night", "夜")]
WD = "月火水木金土日"
GRADE = {"s": ("◎", "行くべき"), "a": ("○", "いい日"), "b": ("△", "微妙"), "c": ("×", "やめとけ")}
TIDE_NAME = [None, "大潮", "大潮", "大潮", "中潮", "中潮", "中潮", "小潮", "小潮", "小潮", "長潮", "若潮", "中潮", "中潮", "大潮", "大潮",
             "大潮", "大潮", "中潮", "中潮", "中潮", "中潮", "小潮", "小潮", "小潮", "長潮", "若潮", "中潮", "中潮", "大潮", "大潮"]
TIDE_PT = {"大潮": 25, "中潮": 19, "若潮": 10, "小潮": 7, "長潮": 4}

# 今の時期に堤防で狙いやすい魚（中部〜西日本の目安）と、その月に判定する狙い（FISH の番号）
SEASON = {
    1: ("メバル・カサゴ（ガシラ）・カレイ", [4, 5, 0]),
    2: ("メバル・カサゴ（ガシラ）・カレイ", [4, 5, 0]),
    3: ("メバル・カサゴ（ガシラ）・カレイ", [4, 5, 0]),
    4: ("メバル・カサゴ（ガシラ）・サヨリ", [4, 5, 0]),
    5: ("アオリイカ（春の大型）・キス・メバル", [2, 3, 4, 5, 0]),
    6: ("小アジ・キス・アオリイカ", [0, 3, 2, 5]),
    7: ("アジ・サバ・キス・イワシ", [0, 3, 5, 4]),
    8: ("アジ・サバ・イワシ・キス", [0, 3, 5, 4]),
    9: ("アジ・青物（ツバス・サゴシ）・アオリイカの新子・タチウオ", [0, 1, 2, 3, 5]),
    10: ("アジ・青物（ツバス・サゴシ）・アオリイカ・タチウオ", [0, 1, 2, 5, 4]),
    11: ("アジ・青物・アオリイカ・カワハギ", [0, 1, 2, 5, 4]),
    12: ("アジ・メバル・カサゴ（ガシラ）・カレイ", [0, 4, 5]),
}


def pref(name):
    return name.split("・")[0]


def moon_age(d):
    jd = dt.datetime(d.year, d.month, d.day, 3, tzinfo=dt.timezone.utc).timestamp() / 86400 + 2440587.5
    syn = 29.530588853
    return ((jd - 2451550.1) % syn + syn) % syn


def tide_name(d):
    return TIDE_NAME[min(30, max(1, int(moon_age(d)) + 1))]


def to_min(s):
    return int(s[11:13]) * 60 + int(s[14:16])


def hm(m):
    m = round(m) % 1440
    return f"{m // 60}:{m % 60:02d}"


def dir_name(deg):
    return ["北", "北東", "東", "南東", "南", "南西", "西", "北西"][round((deg % 360) / 45) % 8]


# ---------------------------------------------------------------- データ（全地点を1回で取る）
def get_json(url, tries=4):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "choka-lab-daily"})
            return json.loads(urllib.request.urlopen(req, timeout=60).read())
        except Exception:
            if k == tries - 1:
                raise
            time.sleep(10 * (k + 1))


def fetch_all():
    lat = ",".join(f"{s[1]:.2f}" for s in SPOTS)
    lon = ",".join(f"{s[2]:.2f}" for s in SPOTS)
    q = f"latitude={lat}&longitude={lon}&timezone=Asia%2FTokyo&forecast_days=3"
    W = get_json("https://api.open-meteo.com/v1/forecast?" + q +
                 "&hourly=temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code"
                 "&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min&wind_speed_unit=ms")
    try:
        S = get_json("https://marine-api.open-meteo.com/v1/marine?" + q +
                     "&hourly=wave_height,sea_level_height_msl,sea_surface_temperature")
    except Exception:
        S = [None] * len(SPOTS)
    if isinstance(W, dict):
        W = [W]
    if isinstance(S, dict):
        S = [S]
    return W, S


# ---------------------------------------------------------------- 判定（forecast.js の analyze と同じ）
def clean_ext(lst, thr):
    """満潮・干潮の並びから小さな山・谷を除く（forecast.js の cleanExt と同じ）"""
    L = list(lst)

    def merge():
        i = 1
        while i < len(L):
            if L[i]["hi"] == L[i - 1]["hi"]:
                drop_prev = L[i]["h"] >= L[i - 1]["h"] if L[i]["hi"] else L[i]["h"] <= L[i - 1]["h"]
                del L[i - 1 if drop_prev else i]
            else:
                i += 1
    merge()
    while True:
        k, mn = -1, thr
        for i in range(1, len(L)):
            d = abs(L[i]["h"] - L[i - 1]["h"])
            if d < mn:
                mn, k = d, i
        if k < 0:
            break
        del L[k - 1:k + 1]
        merge()
    return L


def analyze_day(W, S, fish, date):
    H = W["hourly"]
    sh = (S or {}).get("hourly") or {}
    lv = sh.get("sea_level_height_msl")
    wv = sh.get("wave_height")
    has_tide = bool(lv and any(v is not None for v in lv))
    ref = 0.3
    if has_tide:
        d = sorted(abs(lv[i] - lv[i - 1]) for i in range(1, len(lv)) if lv[i] is not None and lv[i - 1] is not None)
        if d:
            ref = max(0.05, d[int(len(d) * 0.9)])
    ext = []
    if has_tide:
        for i in range(1, len(lv) - 1):
            a, b, c = lv[i - 1], lv[i], lv[i + 1]
            if None in (a, b, c):
                continue
            hi, lo = b >= a and b > c, b <= a and b < c
            if not hi and not lo:
                continue
            den = a - 2 * b + c
            off = 0.5 * (a - c) / den if den else 0
            ext.append(dict(tm=dt.datetime.fromisoformat(H["time"][i]) + dt.timedelta(minutes=off * 60),
                            h=b - 0.25 * (a - c) * off, hi=hi))
        # 潮位のわずかな上下（8cm未満。潮位差の小さい日本海側は潮位差の1割未満）は満潮・干潮に数えない。日をまたぐ時刻は正しい日に入れる
        lvs = [v for v in lv if v is not None]
        thr = min(0.08, 0.1 * (max(lvs) - min(lvs)))
        ext = [dict(t=x["tm"].strftime("%Y-%m-%d"), m=x["tm"].hour * 60 + x["tm"].minute + x["tm"].second / 60,
                    h=x["h"], hi=x["hi"]) for x in clean_ext(ext, thr)]
    di = W["daily"]["time"].index(date)
    sr, ss = to_min(W["daily"]["sunrise"][di]), to_min(W["daily"]["sunset"][di])
    idx = [i for i, t in enumerate(H["time"]) if t[:10] == date]
    tn = tide_name(dt.date.fromisoformat(date))
    win = dict(am=(sr - 60, sr + 90), day=(sr + 90, ss - 90), pm=(ss - 90, ss + 60), night=(ss + 60, 23 * 60))
    slots = []
    for k, label in SLOTS:
        wgt = fish["w"][k]
        if wgt <= 0:
            continue
        s, e = win[k]
        hs = [i for i in idx if (s // 60) * 60 <= to_min(H["time"][i]) <= e]
        if not hs:
            continue
        g = lambda key, i: H[key][i] if H[key][i] is not None else 0
        wind = max(g("wind_speed_10m", i) for i in hs)
        gust = max(g("wind_gusts_10m", i) for i in hs)
        rain = sum(g("precipitation", i) for i in hs)
        thunder = any(g("weather_code", i) >= 95 for i in hs)
        wave = max((wv[i] or 0) for i in hs) if wv else None
        dirs = [g("wind_direction_10m", i) for i in hs]
        dr = dir_name(dirs[len(dirs) // 2])
        move, trend = 0.5, ""
        if has_tide:
            vals = [abs(lv[i] - lv[i - 1]) for i in hs if i > 0 and lv[i] is not None and lv[i - 1] is not None]
            move = min(1, (sum(vals) / len(vals)) / ref) if vals else 0.5
            f0, f1 = lv[hs[0]], lv[hs[-1]]
            if f0 is not None and f1 is not None:
                trend = "上げ潮" if f1 - f0 > 0.08 else ("下げ潮" if f0 - f1 > 0.08 else "潮止まり前後")
        p_tide = TIDE_PT[tn]
        p_move = 25 * move * wgt
        p_wind = 25 if wind <= 3 else 19 if wind <= 5 else 10 if wind <= fish["wind"] else 3 if wind <= fish["wind"] + 2 else 0
        p_wave = 10 if wave is None else 15 if wave <= 0.5 else 10 if wave <= fish["wave"] else 3 if wave <= fish["wave"] + 0.5 else 0
        p_rain = 10 if rain < 0.2 else 6 if rain < 2 else 2 if rain < 5 else 0
        stop = []
        if wind > fish["wind"] + 2:
            stop.append(f"風が強い（{wind:.0f}m/s）")
        if gust > 15:
            stop.append(f"突風（{gust:.0f}m/s）")
        if wave is not None and wave > fish["wave"] + 0.5:
            stop.append(f"波が高い（{wave:.1f}m）")
        if thunder:
            stop.append("雷のおそれ")
        if rain >= 10:
            stop.append("大雨")
        slots.append(dict(k=k, label=label, s=max(0, s), e=min(1439, e), wind=wind, gust=gust, rain=rain, wave=wave, dir=dr,
                          trend=trend, score=round(p_tide + p_move + p_wind + p_wave + p_rain), stop=stop))
    if not slots:
        return None
    ok = [x for x in slots if not x["stop"]]
    best = sorted(ok or slots, key=lambda x: -x["score"])[0]
    grade = "c" if best["stop"] else "s" if best["score"] >= 85 else "a" if best["score"] >= 72 else "b" if best["score"] >= 55 else "c"
    sst = None
    if S and sh.get("sea_surface_temperature"):
        v = [sh["sea_surface_temperature"][i] for i in idx if sh["sea_surface_temperature"][i] is not None]
        sst = sum(v) / len(v) if v else None
    return dict(tn=tn, sr=sr, ss=ss, best=best, grade=grade, sst=sst, all_stop=not ok,
                hilo=[x for x in ext if x["t"] == date])


def build(date):
    W, S = fetch_all()
    month = int(date[5:7])
    season_txt, fish_ids = SEASON[month]
    rows = []
    for si, (name, la, lo) in enumerate(SPOTS):
        cands = []
        for fi in fish_ids:
            r = analyze_day(W[si], S[si] if si < len(S) else None, FISH[fi], date)
            if r:
                cands.append((r, fi))
        if not cands:
            continue
        r, fi = sorted(cands, key=lambda c: ("csab".index(c[0]["grade"]), c[0]["best"]["score"]), reverse=True)[0]
        tmax = W[si]["daily"]["temperature_2m_max"][W[si]["daily"]["time"].index(date)]
        tmin = W[si]["daily"]["temperature_2m_min"][W[si]["daily"]["time"].index(date)]
        rows.append(dict(si=si, name=name, pref=pref(name), fish=FISH[fi]["name"], tmax=tmax, tmin=tmin, **r))
    return rows, season_txt


# ---------------------------------------------------------------- ページ
def e(s):
    return html.escape(str(s))


def date_jp(date):
    d = dt.date.fromisoformat(date)
    return f"{d.year}年{d.month}月{d.day}日（{WD[d.weekday()]}）"


def spot_card(r):
    b = r["best"]
    g, gl = GRADE[r["grade"]]
    hl = "　".join(("満潮 " if x["hi"] else "干潮 ") + hm(x["m"]) for x in r["hilo"][:4]) or "—"
    wave = f'{b["wave"]:.1f}m' if b["wave"] is not None else "—"
    sst = f'{r["sst"]:.1f}℃' if r["sst"] is not None else "—"
    if r["all_stop"]:
        main = f'<p class="dn-stop">今日はやめておこう：{e("・".join(b["stop"]))}</p>'
    else:
        main = (f'<p class="dn-best"><b>{e(r["fish"])}</b>　{e(b["label"])} {hm(b["s"])}〜{hm(b["e"])}'
                f'<span>{e(b["trend"])}</span></p>')
    return (f'<article class="dn g-{r["grade"]}" id="s{r["si"]}">'
            f'<div class="dn-h"><span class="dn-g">{g}</span><div><h3>{e(r["name"])}</h3><small>{gl}・{b["score"]}点</small></div></div>'
            f'{main}'
            f'<dl><div><dt>風</dt><dd>{b["dir"]} {b["wind"]:.0f}m/s</dd></div><div><dt>波</dt><dd>{wave}</dd></div>'
            f'<div><dt>潮</dt><dd>{r["tn"]}</dd></div><div><dt>水温</dt><dd>{sst}</dd></div>'
            f'<div><dt>気温</dt><dd>{r["tmin"]:.0f}〜{r["tmax"]:.0f}℃</dd></div>'
            f'<div><dt>日の出・入り</dt><dd>{hm(r["sr"])}・{hm(r["ss"])}</dd></div></dl>'
            f'<p class="dn-tide">{hl}</p></article>')


STYLE = """
.dsum{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:6px 0 4px}
.dsum div{background:var(--card,#fff);color:var(--ink,#1b2733);border-radius:14px;padding:10px 6px;text-align:center;box-shadow:0 2px 8px rgba(11,42,69,.08)}
.dsum b{display:block;font-size:26px}.dsum small{font-size:12px;color:var(--sub,#5b6b7a)}
.dpick{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
.dpick a{background:var(--card,#fff);border:1px solid var(--line,#d6dde4);border-radius:999px;padding:6px 12px;font-size:13px;color:var(--ink,#0b2a45);text-decoration:none}
.dpref{margin:26px 0 8px;font-size:18px;color:inherit;border-left:6px solid var(--red);padding-left:10px}
.dgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
.dn{background:var(--card,#fff);color:var(--ink,#1b2733);border-radius:16px;padding:14px 16px;box-shadow:0 2px 10px rgba(11,42,69,.08);border-top:6px solid #b9c3cc}
.dn.g-s{border-top-color:#e2283a}.dn.g-a{border-top-color:#f3b400}.dn.g-b{border-top-color:#6aa7d8}
.dn-h{display:flex;gap:10px;align-items:center}.dn-h h3{margin:0;font-size:17px}.dn-h small{color:var(--sub,#5b6b7a)}
.dn-g{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-size:24px;font-weight:900;background:var(--chip,#eef2f5);color:var(--ink,#0b2a45)}
.g-s .dn-g{background:#e2283a;color:#fff}.g-a .dn-g{background:#ffd84f;color:#0b2a45}
.dn-best{margin:10px 0 6px;font-size:15px}.dn-best span{margin-left:8px;font-size:12px;background:#eef6ff;border-radius:999px;padding:2px 8px;color:#225}
.dn-stop{margin:10px 0 6px;color:#c21d2f;font-weight:700}
.dn dl{display:grid;grid-template-columns:repeat(3,1fr);gap:4px 8px;margin:0}
.dn dl div{background:var(--chip,#f6f8fa);border-radius:8px;padding:4px 6px}.dn dt{font-size:11px;color:var(--sub,#6b7785)}.dn dd{margin:0;font-size:14px;font-weight:700}
.dn-tide{margin:8px 0 0;font-size:12px;color:var(--sub,#4a5866)}
.dseason{background:#fff8de;color:#1b2733;border-radius:14px;padding:12px 16px;margin:12px 0}
.dseason b{color:#b5121b}
.dold{columns:2;font-size:14px}.dold a{display:block;padding:3px 0}
@media(max-width:560px){.dsum b{font-size:22px}.dn dl{grid-template-columns:repeat(2,1fr)}}
"""


def page(date, rows, season_txt, canonical, archive=False):
    now = dt.datetime.now(JST)
    cnt = {g: sum(1 for r in rows if r["grade"] == g) for g in "sabc"}
    top = sorted([r for r in rows if r["grade"] in "sa"], key=lambda r: -r["best"]["score"])[:8]
    pick = "".join(f'<a href="#s{r["si"]}">{GRADE[r["grade"]][0]} {e(r["name"])}</a>' for r in top) or "<span>今日は◎・○の釣り場がありません</span>"
    body = []
    for pf in PREF_ORDER:
        rs = [r for r in rows if r["pref"] == pf]
        if rs:
            body.append(f'<h2 class="dpref">{e(pf)}</h2><div class="dgrid">' + "".join(spot_card(r) for r in rs) + "</div>")
    title = f"今日の堤防情報 {date_jp(date)}｜釣果ラボ"
    up = "./" if not archive else "../"
    back = f'<a href="{up}kyou.html">今日の分を見る →</a>' if archive else f'<a href="daily/">これまでの堤防情報 →</a>'
    return f"""<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(date_jp(date))}の全国{len(rows)}か所の堤防の釣れそう度。潮回り・満潮干潮・風・波・水温と、今の時期に釣れる魚。毎朝更新。">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="今日、行くならどこ？ 全国{len(rows)}か所の堤防を毎朝判定。">
<meta property="og:image" content="https://choka-lab.github.io/img/ogp.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="{canonical}">
<link rel="icon" href="{up}img/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{up}style.css?v=2">
<style>{STYLE}</style>
</head>
<body>
<nav class="topbar"><a class="tlogo" href="{up}"><img src="{up}img/home/logo_kids.png" alt="">釣果ラボ</a><div class="tnav"><a href="{up}kyou.html"{' aria-current="page"' if not archive else ''}>今日</a><a href="{up}yohou.html">予報</a><a href="{up}post.html">画像</a><a href="{up}log.html">ノート</a></div></nav>
<header class="ph ph-yohou">
  <div class="brand"><img src="{up}img/home/logo_kids.png" alt="" width="52" height="52"><div><h1>今日の堤防情報</h1>
  <p>{e(date_jp(date))}　毎朝更新（{now.hour}:{now.minute:02d} 更新）　<a href="{up}">← ホーム</a></p></div></div>
</header>
<main>
  <div class="dsum"><div><b>{cnt['s']}</b><small>◎ 行くべき</small></div><div><b>{cnt['a']}</b><small>○ いい日</small></div><div><b>{cnt['b']}</b><small>△ 微妙</small></div><div><b>{cnt['c']}</b><small>× やめとけ</small></div></div>
  <div class="dseason">🎣 <b>{date[5:7].lstrip('0')}月に堤防で狙いやすい魚</b>：{e(season_txt)}<br><small>中部〜西日本の目安です。地域や年によって変わります。</small></div>
  <p style="margin:14px 0 0;font-weight:700">今日のおすすめの釣り場</p>
  <div class="dpick">{pick}</div>
  <a class="cta" href="{up}yohou.html">🌊 週末や行ける日を選んで予報を見る →</a>
  {''.join(body)}
  <p style="margin-top:26px">{back}</p>
</main>
<footer>
  <p>各釣り場で、今の時期の狙いの中から今日いちばん点数の高いものを表示しています。◎＝85点以上、○＝72点以上、△＝55点以上、×＝それ未満か風・波・雷などで危ない日。釣れることを約束するものではありません。</p>
  <p>潮回りは月齢からの目安、満潮・干潮の時刻と水温は海況モデルの予測値で、港の潮見表や実際の水温とずれることがあります。風や波が強い日、立入禁止の場所には行かないでください。ライフジャケットを着けましょう。</p>
  <p>気象・海況データ：<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>（CC BY 4.0）</p>
</footer>
</body>
</html>
"""


def home_block(date, rows, season_txt):
    top = sorted([r for r in rows if r["grade"] in "sa"], key=lambda r: -r["best"]["score"])[:5]
    cnt = sum(1 for r in rows if r["grade"] in "sa")
    li = "".join(f'<li><span class="m g-{r["grade"]}">{GRADE[r["grade"]][0]}</span><b>{e(r["name"])}</b>'
                 f'<small>{e(r["fish"])}・{e(r["best"]["label"])} {hm(r["best"]["s"])}〜</small></li>' for r in top)
    if not li:
        li = "<li><b>今日は全国的に風や波が強めです。</b><small>無理せず、次の行ける日を予報でチェック。</small></li>"
    return (f'<!--DAILY-->\n  <section id="today">\n    <h2>今日の堤防情報 <small class="upd">{e(date_jp(date))} 更新</small></h2>\n'
            f'    <p class="sec-sub">全国{len(rows)}か所の堤防を毎朝判定。◎・○の釣り場は今日 {cnt} か所。今の時期は {e(season_txt)}。</p>\n'
            f'    <ul class="today">{li}</ul>\n'
            f'    <a class="more" href="kyou.html">全国の今日の堤防情報を見る →</a>\n  </section>\n  <!--/DAILY-->')


def main():
    date = sys.argv[1] if len(sys.argv) > 1 else dt.datetime.now(JST).date().isoformat()
    rows, season_txt = build(date)
    if len(rows) < 10:
        sys.exit(f"判定できた地点が少なすぎます（{len(rows)}）")
    (ROOT / "data").mkdir(exist_ok=True)
    (ROOT / "daily").mkdir(exist_ok=True)
    (ROOT / "data" / "today.json").write_text(json.dumps(
        dict(date=date, season=season_txt, spots=[dict(name=r["name"], grade=r["grade"], score=r["best"]["score"], fish=r["fish"],
                                                       slot=r["best"]["label"], start=hm(r["best"]["s"]), end=hm(r["best"]["e"]),
                                                       wind=round(r["best"]["wind"], 1), tide=r["tn"],
                                                       sst=None if r["sst"] is None else round(r["sst"], 1)) for r in rows]),
        ensure_ascii=False, indent=1), encoding="utf-8")
    base = "https://choka-lab.github.io/"
    (ROOT / "kyou.html").write_text(page(date, rows, season_txt, base + "kyou.html"), encoding="utf-8")
    (ROOT / "daily" / f"{date}.html").write_text(page(date, rows, season_txt, base + f"daily/{date}.html", archive=True), encoding="utf-8")
    # これまでの一覧
    days = sorted((p.stem for p in (ROOT / "daily").glob("20*.html")), reverse=True)
    lst = "".join(f'<a href="{d}.html">{e(date_jp(d))}</a>' for d in days)
    (ROOT / "daily" / "index.html").write_text(f"""<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>これまでの堤防情報｜釣果ラボ</title><link rel="canonical" href="{base}daily/">
<link rel="icon" href="../img/icon.svg" type="image/svg+xml"><link rel="stylesheet" href="../style.css?v=2"><style>{STYLE}</style></head>
<body><nav class="topbar"><a class="tlogo" href="../"><img src="../img/home/logo_kids.png" alt="">釣果ラボ</a><div class="tnav"><a href="../kyou.html">今日</a><a href="../yohou.html">予報</a><a href="../post.html">画像</a><a href="../log.html">ノート</a></div></nav>
<header class="ph ph-yohou"><div class="brand"><img src="../img/home/logo_kids.png" alt="" width="52" height="52"><div><h1>これまでの堤防情報</h1><p>毎朝の判定の記録　<a href="../kyou.html">← 今日の分</a></p></div></div></header>
<main><div class="dold">{lst}</div></main>
<footer><p>気象・海況データ：<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>（CC BY 4.0）</p></footer>
</body></html>
""", encoding="utf-8")
    # トップページの欄
    ip = ROOT / "index.html"
    s = ip.read_text(encoding="utf-8")
    s2 = re.sub(r"<!--DAILY-->.*?<!--/DAILY-->", lambda m: home_block(date, rows, season_txt), s, flags=re.S)
    if s2 != s:
        ip.write_text(s2, encoding="utf-8")
    print(date, len(rows), "地点", {g: sum(1 for r in rows if r["grade"] == g) for g in "sabc"})


if __name__ == "__main__":
    main()
