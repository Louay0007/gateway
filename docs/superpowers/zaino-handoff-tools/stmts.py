"""Remove whole statements (paren-balanced, ending in ';') whose text matches a pattern."""
import re
START=re.compile(r'^\s*(expect\(|vi\.mock\(|vi\.spyOn\(|await expect\(|mocks\.|\w+Mocks?\.|\w+\.mock|const \w+ = vi\.|const \{|import |mock\w+\.|socketCapture\.|track\w+\.)')
def drop(p,pat):
    L=open(p).read().split('\n'); out=[]; i=0; n=0
    while i<len(L):
        if START.match(L[i]):
            j=i; d=0; buf=''
            while j<len(L):
                buf+=L[j]+'\n'
                t=re.sub(r'"(?:\\.|[^"\\])*"|`[^`]*`','',L[j]); d+=sum(t.count(c) for c in '([{')-sum(t.count(c) for c in ')]}')
                if d<=0 and L[j].rstrip().endswith(';'): break
                j+=1
                if j-i>60: break
            if re.search(pat,buf) and j-i<=60:
                n+=1; i=j+1
                if out and out[-1]=='' and i<len(L) and L[i]=='': i+=1
                continue
        out.append(L[i]); i+=1
    open(p,'w').write('\n'.join(out)); return n
