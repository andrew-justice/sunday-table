import sqlite3, sys, re
import os
DB = os.environ.get('USDA_DB', 'usda.sql3')
c = sqlite3.connect(DB)
def search(terms, n=4, group=None):
    words = [w.lower() for w in terms.split()]
    q = "select id, long_desc, food_group_id from food where " + " and ".join(["lower(long_desc) like ?"]*len(words))
    rows = c.execute(q, [f"%{w}%" for w in words]).fetchall()
    rows.sort(key=lambda r: (len(r[1]), r[0]))
    return rows[:n]
if __name__ == "__main__":
    for line in sys.stdin:
        line = line.strip()
        if not line: continue
        key, terms = line.split(":", 1)
        res = search(terms.strip())
        print(f"## {key} <- {terms.strip()}")
        for r in res: print(f"   {r[0]:>5}  {r[1]}")
