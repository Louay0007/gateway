import json,os,urllib.request,urllib.error,glob,sys,time
home=os.path.expanduser
key=open(home('~/.zaino-spike-key')).read().strip()
def sess():
    for p in glob.glob(home('~/.zaino-agent/agent-canvas/*key*'))+glob.glob('/private/tmp/claude-501/s/262981852250/scratchpad/live-state/*key*'):
        if p.endswith('api-key.txt'): return open(p).read().strip()
SK=sess(); B='http://localhost:19000'
def call(path,body=None,method=None):
    r=urllib.request.Request(B+path,data=None if body is None else json.dumps(body).encode(),method=method or('POST' if body is not None else 'GET'),headers={'Content-Type':'application/json','X-Session-API-Key':SK or ''})
    t=time.time()
    try: x=urllib.request.urlopen(r,timeout=60); s,b=x.status,x.read().decode()
    except urllib.error.HTTPError as e: s,b=e.code,e.read().decode()
    return s,b.replace(key,'<KEY>'),round(time.time()-t,1)
if __name__=='__main__':
    print('session key found',bool(SK))
    def llm(m,k,u='https://api.zaino-ai.com/v1'): return {"llm":{"model":"openai/"+m,"api_key":k,"base_url":u,"auth_type":"api_key","subscription_vendor":None,"provider_connection_id":None,"stream":True,"force_string_serializer":True},"include_secrets":True}
    for n,b in [('good '+m,llm(m,key)) for m in('smart','fast','frontier','fable')]+[('bad key',llm('smart','zn-invalid')),('unreachable',llm('smart',key,'http://127.0.0.1:9/v1'))]:
        s,t,d=call('/api/profiles/test/validate',b); print(n,s,d,t[:600])
