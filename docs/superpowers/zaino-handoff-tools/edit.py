"""Small helpers for scripted edits: rep, cut, dele."""
import re
def rep(p,*prs):
    s=open(p).read()
    for a,b in prs:
        assert a in s,(p,a[:90]); s=s.replace(a,b)
    open(p,'w').write(s)
def cut(p,*r):
    s=open(p).read()
    for a,b,x in r:
        i=s.index(a); j=s.index(b,i); s=s[:i]+x+s[j:]
    open(p,'w').write(s)
def dele(p,titles,kind=r'(?:it|describe)(?:\.each\(.*?\))?\(\s*'):
    s=open(p).read()
    for t in titles:
        m=re.search(r'^( *)'+kind+r'"'+re.escape(t),s,re.M); assert m,(p,t)
        end='\n'+m[1]+'});\n'; j=s.index(end,m.start())+len(end); s=s[:m.start()]+s[j:].lstrip('\n')
    open(p,'w').write(s)
