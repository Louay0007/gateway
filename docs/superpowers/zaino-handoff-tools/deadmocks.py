import re,subprocess,os
for f in subprocess.run("git ls-files -- __tests__ src tests | grep -E '\\.test\\.tsx?$'",shell=True,capture_output=True,text=True).stdout.split():
    if not os.path.exists(f): continue
    for m in re.finditer(r'(?:mock|importActual|import|doMock|importOriginal)(?:<[^(]*>)?\(\s*"#/([^"]+)"',open(f).read()):
        b='src/'+m[1]
        if not any(os.path.exists(b+e) for e in ('','.ts','.tsx','/index.ts','/index.tsx','.json')): print(f,m[1])
