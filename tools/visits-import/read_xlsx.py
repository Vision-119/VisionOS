# 「VS영업기획 현황판」 영업보고의 [엑셀] 내려받기 파일(지자체_영업방문관리_YYYYMMDD.xlsx)을 읽어
# 한 줄에 기록 하나씩 JSON 으로 stdout 에 낸다. import-visits.mjs 가 부른다. 값은 화면에 찍지 않는다.
import json, sys, datetime
import openpyxl

sys.stdout.reconfigure(encoding="utf-8")  # Windows 기본(cp949) 대신 UTF-8 로 내보낸다

COLS = {"광역": "region", "기관명": "org", "방문부서": "dept", "직책": "pos", "담당자명": "name", "연락처": "tel",
        "email": "email", "방문일": "date", "방문상태": "status", "현안·메모": "memo", "후속액션": "next",
        "호응도": "react", "비고": "note", "작성자": "writer"}

def cell(v):
    if v is None:
        return ""
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.strftime("%Y-%m-%d")
    return str(v).strip()

wb = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)
for ws in wb.worksheets:
    rows = ws.iter_rows(values_only=True)
    head = [cell(h) for h in next(rows, [])]
    keys = [COLS.get(h) for h in head]
    if "org" not in keys:
        continue
    for r in rows:
        rec = {k: cell(v) for k, v in zip(keys, r) if k}
        if rec.get("org"):
            rec["sheet"] = ws.title
            print(json.dumps(rec, ensure_ascii=False))
