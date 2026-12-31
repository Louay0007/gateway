// unused.cjs: remove declarations oxlint reports as unused (consts, functions, types, destructured names); list the rest.
const repo='/Users/user/Workspace/zaino-agent';const {ts}=require(repo+'/node_modules/ts-morph');const K=ts.SyntaxKind;const fs=require('fs');const {spawnSync}=require('child_process');
const targets=process.argv.slice(2);let rest=[];
for(let i=0;i<12;i++){
  const o=JSON.parse(spawnSync('npx',['oxlint','-c','.oxlintrc.json','-f','json',...(targets.length?targets:['src'])],{cwd:repo,encoding:'utf8',maxBuffer:1e9}).stdout);
  const by={};rest=[];
  for(const d of o.diagnostics){if(!/no-unused-vars/.test(d.code||'')){continue}
    if(/is imported/.test(d.message)){continue}
    (by[d.filename]??=[]).push(d)}
  let n=0;
  for(const [f,ds] of Object.entries(by)){
    let s=fs.readFileSync(repo+'/'+f,'utf8');const sf=ts.createSourceFile(f,s,ts.ScriptTarget.Latest,true,f.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
    const cuts=[];
    for(const d of ds){const buf=Buffer.from(s,'utf8');const off=buf.subarray(0,d.labels[0].span.offset).toString('utf8').length;
      let node=null;(function v(x){if(x.getStart(sf)<=off&&off<x.getEnd()){node=x;x.forEachChild(v)}})(sf);
      while(node&&node.kind!==K.Identifier)node=node.parent;const p=node&&node.parent;let c=null;
      if(p){ const whole=x=>{const full=x.getFullStart();let st=x.getStart(sf);const lead=ts.getLeadingCommentRanges(s,full)||[];const near=lead.filter((r,ix)=>!/\n[ \t]*\n/.test(s.slice(r.end,ix+1<lead.length?lead[ix+1].pos:st))&&!/eslint-disable(?!-next)/.test(s.slice(r.pos,r.end)));let k=st;for(let j=lead.length-1;j>=0;j--){if(/\n[ \t]*\n/.test(s.slice(lead[j].end,k)))break;k=lead[j].pos}return[k,x.getEnd()]};
        if(ts.isVariableDeclaration(p)&&p.name===node&&p.parent.declarations.length===1)c=whole(p.parent.parent);
        else if((ts.isFunctionDeclaration(p)||ts.isInterfaceDeclaration(p)||ts.isTypeAliasDeclaration(p))&&p.name===node)c=whole(p);
        else if(ts.isBindingElement(p)&&ts.isObjectBindingPattern(p.parent)&&ts.isVariableDeclaration(p.parent.parent)&&!p.dotDotDotToken&&!p.parent.elements.some(e=>e.dotDotDotToken)){
          if(p.parent.elements.length===1)c=whole(p.parent.parent.parent.parent);else{const m=/^\s*,/.exec(s.slice(p.getEnd()));c=[p.getFullStart(),p.getEnd()+(m?m[0].length:0)]}}
        else if(ts.isBindingElement(p)&&ts.isObjectBindingPattern(p.parent)&&ts.isParameter(p.parent.parent)&&p.parent.elements.length>1){const m=/^\s*,/.exec(s.slice(p.getEnd()));c=[p.getFullStart(),p.getEnd()+(m?m[0].length:0)]}
      }
      if(c)cuts.push(c);else rest.push(`${f}:${d.labels[0].span.line} ${d.message.slice(0,80)}`)}
    cuts.sort((a,b)=>b[0]-a[0]);let lim=Infinity;for(const [a,b] of cuts){if(b>lim)continue;s=s.slice(0,a)+s.slice(b);lim=a;n++}
    fs.writeFileSync(repo+'/'+f,s)}
  if(!n)break;console.log('pass',i,'removed',n);
  spawnSync('python3',[__dirname+'/prune.py'],{cwd:repo});
}
console.log(rest.join('\n'));
