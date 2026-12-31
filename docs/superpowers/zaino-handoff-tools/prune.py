"""Remove imports oxlint reports as unused; print anything else unused for manual editing. Run in repo root."""
import json,re,subprocess,collections,sys
for _ in range(4):
    out=subprocess.run(["npx","oxlint","-c",".oxlintrc.json","-f","json","src"],capture_output=True,text=True).stdout
    names=collections.defaultdict(set); rest=[]
    for d in json.loads(out)["diagnostics"]:
        if "no-unused-vars" not in d.get("code",""): rest.append((d["filename"],d["labels"][0]["span"]["line"],d["message"][:110])); continue
        m=re.match(r"(Identifier|Type) '(.+?)' is imported",d["message"])
        if m: names[d["filename"]].add(m[2])
        else: rest.append((d["filename"],d["labels"][0]["span"]["line"],d["message"][:110]))
    if not names: break
    for f,ns in names.items():
        s=open(f).read()
        def fix(m):
            t=m[0]; dflt,ty=m[2],m[1] or ""
            clause=m[2]; src=m[3]
            b=re.search(r"\{([^}]*)\}",clause,re.S)
            specs=[]
            if b:
                body=re.sub(r"//[^\n]*","",b[1])
                specs=[x.strip() for x in body.split(",") if x.strip()]
                specs=[x for x in specs if re.split(r"\s+as\s+",re.sub(r"^type\s+","",x))[-1].strip() not in ns]
            head=re.sub(r"\{[^}]*\}","",clause,flags=re.S).strip().strip(",").strip()
            if head and re.sub(r"^\*\s+as\s+","",head) in ns: head=""
            parts=[p for p in (head,"{ "+", ".join(specs)+" }" if specs else "") if p]
            if not parts: return ""
            return f"import {ty}{', '.join(parts)} from {src};\n"
        def maybe(m):
            return fix(m) if any(re.search(r"\b"+re.escape(n)+r"\b",m[2]) for n in ns) else m[0]
        s=re.sub(r"^import (type )?([\w*{][^;]*?) from (\"[^\"]+\");\n",maybe,s,flags=re.M|re.S)
        open(f,"w").write(s)
    subprocess.run(["npx","prettier","--write","--log-level=error",*names])
for r in rest: print(*r)
