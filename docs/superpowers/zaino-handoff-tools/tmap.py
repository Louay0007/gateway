import re,subprocess,sys
pat=sys.argv[1]
fs=subprocess.run(['git','grep','-lE',pat,'--','__tests__','src/**/*.test.ts','src/**/*.test.tsx','tests'],capture_output=True,text=True).stdout.split()
for p in fs:
    L=open(p).read().split('\n'); cur='(top)'; out={}
    for i,l in enumerate(L):
        m=re.match(r'^\s*(?:it|test|describe)(?:\.\w+(?:\(.*\))?)?\(\s*(.*)',l)
        if m:
            t=m[1] or L[i+1].strip(); cur=('D ' if 'describe' in l else '')+t[:110]
        elif re.match(r'^(  )?\}\);?$',l): 
            if re.search(pat,l): pass
        if re.search(pat,l): out.setdefault(cur,[]).append(f'{i+1}:{l.strip()[:70]}')
    print('##',p)
    for k,v in out.items(): print('  -',k,'|',len(v),'|',' ; '.join(v[:3]))
