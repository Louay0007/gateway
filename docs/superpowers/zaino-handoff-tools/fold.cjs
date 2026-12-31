// fold.cjs [--write] <seeds.json> files...: partially evaluate checks that are now constant and drop dead branches.
const path=require('path'),fs=require('fs');const repo='/Users/user/Workspace/zaino-agent';
const {ts}=require(repo+'/node_modules/ts-morph');const K=ts.SyntaxKind;
let args=process.argv.slice(2);const write=args[0]==='--write'&&args.shift();
const rev=(k,v)=>v==='@undefined'?undefined:v;const seeds=(function w(o){if(o&&typeof o==='object'){for(const k of Object.keys(o))o[k]=w(o[k]);return o}return o==='@undefined'?undefined:o})(JSON.parse(fs.readFileSync(args.shift(),'utf8'))); // {calls:{fn:const}, ids:{name:const}, cmp:[{prop,value,is}]}
const isObj=v=>v&&typeof v==='object';const lit=v=>v===null?'null':isObj(v)?'__OBJ__':String(v);
function run(file){
  let src=fs.readFileSync(file,'utf8'),orig=src;const notes=[];
  for(let pass=0;pass<8;pass++){const out=once(src,file,notes);if(out===src)break;src=out;}
  if(src!==orig){if(write)fs.writeFileSync(file,src);console.log((write?'W ':'D ')+file);[...new Set(notes)].forEach(n=>console.log('   '+n));return 1}return 0}
function once(src,file,notes){
  const sf=ts.createSourceFile(file,src,ts.ScriptTarget.Latest,true,file.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  const MISS=Symbol();const scopes=[];// {name:const}
  const fnConst={};
  // consts whose initializer folds, and functions that return a constant
  function find(name){for(let i=scopes.length-1;i>=0;i--)if(Object.hasOwn(scopes[i],name))return scopes[i][name];return MISS}
  const C=v=>({c:v,t:lit(v),ch:true});
  const constOf=n=>{ if(n.kind===K.TrueKeyword)return true;if(n.kind===K.FalseKeyword)return false;if(n.kind===K.NullKeyword)return null;return undefined};
  function wrapStmtBlock(n,r){return r.t}
  function gen(n,replace){ // splice children
    let t='',pos=n.getStart(sf),ch=false;
    n.forEachChild(c=>{const s=c.getStart(sf);if(s<pos)return;const r=replace?replace(c)||simp(c):simp(c);t+=src.slice(pos,s)+r.t;pos=c.getEnd();if(r.ch)ch=true});
    t+=src.slice(pos,n.getEnd());return ch?{t,ch}:{t:n.getText(sf),ch:false}}
  function need(n,r){ // parenthesize
    return r.t}
  function stmts(list,start,end){ // process statement list
    let t='',pos=start,ch=false,dead=false;const sc={};scopes.push(sc);
    for(const s of list){
      if(dead){ if(s.kind===K.FunctionDeclaration){} else {pos=s.getEnd();ch=true;continue} }
      if(s.kind===K.VariableStatement&&(s.declarationList.flags&ts.NodeFlags.Const)&&s.declarationList.declarations.length===1&&!s.modifiers){
        const d=s.declarationList.declarations[0];
        if(d.initializer&&d.name.kind===K.ObjectBindingPattern){const r=simp(d.initializer);if('c' in r&&isObj(r.c)){let bad=false;for(const e of d.name.elements){if(e.dotDotDotToken||e.name.kind!==K.Identifier){bad=true;break}const key=(e.propertyName||e.name).getText(sf);let v=Object.hasOwn(r.c,key)?r.c[key]:undefined;if(v===undefined&&e.initializer){const q=simp(e.initializer);if('c' in q)v=q.c;else{bad=true;notes.push('default '+e.getText(sf));}}if(!Object.hasOwn(r.c,key))notes.push('unknown member '+key+' of '+d.initializer.getText(sf).slice(0,50));sc[e.name.text]=v}
          if(!bad){pos=s.getEnd();ch=true;continue}}}
        if(d.initializer&&d.name.kind===K.Identifier){const r=simp(d.initializer);if('c' in r&&r.ch){sc[d.name.text]=r.c;pos=s.getEnd();ch=true;continue}}
      }
      if(s.kind===K.FunctionDeclaration&&s.name&&s.body&&s.body.statements.length===1&&s.body.statements[0].kind===K.ReturnStatement&&s.body.statements[0].expression){
        const r=simp(s.body.statements[0].expression);if('c' in r&&r.ch){ if(!s.modifiers){sc['()'+s.name.text]=r.c;pos=s.getEnd();ch=true;continue} notes.push('exported const fn: '+s.name.text+' = '+lit(r.c)) }}
      const r=stmt(s);
      if(r.drop){pos=s.getEnd();ch=true;continue}
      t+=src.slice(pos,s.getStart(sf))+r.t;pos=s.getEnd();if(r.ch)ch=true;
      if(r.ends)dead=true;
    }
    t+=src.slice(pos,end);scopes.pop();return{t,ch,dead}}
  function blockInner(n){ if(n.kind===K.Block){const r=stmts(n.statements,n.getStart(sf)+1,n.getEnd()-1);const last=n.statements[n.statements.length-1];return{t:r.t.trim(),ch:r.ch,ends:r.dead||(last&&(last.kind===K.ReturnStatement||last.kind===K.ThrowStatement))}}
    const r=stmt(n);return{t:r.drop?'':r.t,ch:r.ch,ends:n.kind===K.ReturnStatement||n.kind===K.ThrowStatement}}
  function stmt(s){
    if(s.kind===K.IfStatement){const c=simp(s.expression);
      if('c' in c){ if(c.c){const b=blockInner(s.thenStatement);return b.t?{t:b.t,ch:true,ends:b.ends}:{drop:true}}
        if(s.elseStatement){ if(s.elseStatement.kind===K.IfStatement){const r=stmt(s.elseStatement);return r.drop?r:{...r,ch:true}} const b=blockInner(s.elseStatement);return b.t?{t:b.t,ch:true,ends:b.ends}:{drop:true}}
        return{drop:true}}
      const a=simp(s.thenStatement);let e=null;if(s.elseStatement){e=s.elseStatement.kind===K.IfStatement?stmt(s.elseStatement):simp(s.elseStatement)}
      if(!c.ch&&!a.ch&&!(e&&(e.ch||e.drop)))return{t:s.getText(sf),ch:false};
      return{t:`if (${c.t}) ${a.t}`+(e&&!e.drop?` else ${e.t}`:''),ch:true}}
    if(s.kind===K.ReturnStatement||s.kind===K.ThrowStatement)return{...pick(gen(s)),ends:false};
    return pick(gen(s))}
  const pick=r=>({t:r.t,ch:r.ch});
  function simp(n){
    switch(n.kind){
      case K.SourceFile:{const r=stmts(n.statements,0,src.length);return r}
      case K.Block:{const r=stmts(n.statements,n.getStart(sf)+1,n.getEnd()-1);return r.ch?{t:'{'+r.t+'}',ch:true}:{t:n.getText(sf),ch:false}}
      case K.TrueKeyword:case K.FalseKeyword:case K.NullKeyword:return{c:constOf(n),t:n.getText(sf),ch:false};
      case K.ParenthesizedExpression:{const r=simp(n.expression);if('c' in r)return r;if(!r.ch)return{t:n.getText(sf),ch:false};
        const simple=/^[\w.$?!()\[\]"']+$/.test(r.t);return{t:simple||r.t.startsWith('<')&&0?r.t:`(${r.t})`,ch:true}}
      case K.Identifier:{const p=n.parent;const v=Object.hasOwn(seeds.ids||{},n.text)?seeds.ids[n.text]:find(n.text);
        if(v===MISS)break;
        if(ts.isPropertyAccessExpression(p)&&p.name===n||ts.isPropertyAssignment(p)&&p.name===n||ts.isBindingElement(p)||ts.isParameter(p)||ts.isVariableDeclaration(p)&&p.name===n||ts.isPropertySignature(p)||ts.isJsxAttribute(p)||ts.isImportSpecifier(p)||ts.isTypeReferenceNode(p)||ts.isTypeQueryNode(p)||ts.isExportSpecifier(p))break;
        return C(v)}
      case K.ShorthandPropertyAssignment:{const v=find(n.name.text);if(v!==MISS)return{t:`${n.name.text}: ${lit(v)}`,ch:true};break}
      case K.PrefixUnaryExpression:if(n.operator===K.ExclamationToken){const r=simp(n.operand);if('c' in r&&(r.ch||1))return{c:!r.c,t:lit(!r.c),ch:r.ch};return r.ch?{t:'!'+r.t,ch:true}:{t:n.getText(sf),ch:false}}break;
      case K.CallExpression:{ if(n.expression.kind===K.Identifier&&n.expression.text==='Boolean'&&n.arguments.length===1){const a=simp(n.arguments[0]);if('c' in a)return C(!!a.c)}
        if(n.expression.kind===K.Identifier){const nm=n.expression.text;if(Object.hasOwn(seeds.calls||{},nm))return C(seeds.calls[nm]);const v=find('()'+nm);if(v!==MISS)return C(v);const o=find(nm);if(o!==MISS&&isObj(o)&&Object.hasOwn(o,'$fn'))return C(o.$fn)}
        if(n.expression.kind===K.PropertyAccessExpression&&n.expression.questionDotToken){const a=simp(n.expression.expression);if('c' in a&&a.ch&&a.c==null)return C(undefined)}
        const last=n.arguments[n.arguments.length-1];
        if(last&&last.kind===K.ArrayLiteralExpression&&n.expression.kind!==K.PropertyAccessExpression&&/^use/.test(n.expression.getText(sf))||last&&last.kind===K.ArrayLiteralExpression&&/^React\.use/.test(n.expression.getText(sf)))
          return gen(n,c=>{if(c!==last)return null;const rs=last.elements.map(simp);if(!rs.some(r=>r.ch))return null;return{t:'['+rs.filter(r=>!('c' in r)).map(r=>r.t).join(', ')+']',ch:true}});
        break}
      case K.PropertyAccessExpression:{if(Object.hasOwn(seeds.props||{},n.name.text)&&!(ts.isBinaryExpression(n.parent)&&n.parent.left===n&&n.parent.operatorToken.kind===K.EqualsToken))return C(seeds.props[n.name.text]);const a=simp(n.expression);if('c' in a&&a.ch){if(isObj(a.c))return C(Object.hasOwn(a.c,n.name.text)?a.c[n.name.text]:undefined);if(a.c==null)return C(undefined)}
        return a.ch?{t:a.t+src.slice(n.expression.getEnd(),n.getEnd()),ch:true}:{t:n.getText(sf),ch:false}}
      case K.ConditionalExpression:{const c=simp(n.condition);if('c' in c){const r=simp(c.c?n.whenTrue:n.whenFalse);return{...r,ch:true}}break}
      case K.SpreadAssignment:case K.SpreadElement:{const r=simp(n.expression);if('c' in r&&!r.c)return{t:'',ch:true,gone:true};
        const m=/^\(?\{([\s\S]*)\}\)?$/.exec(r.t);if(r.ch&&m&&n.kind===K.SpreadAssignment){const x=m[1].trim().replace(/,$/,'');return{t:x,ch:true,gone:!x}};break}
      case K.ObjectLiteralExpression:case K.ArrayLiteralExpression:{const els=n.properties||n.elements;let ch=false;const o=[];let pos=n.getStart(sf)+1;let t='';
        for(const e of els){const r=simp(e);if(r.ch)ch=true;let end=e.getEnd();const m=/^\s*,/.exec(src.slice(end));if(r.gone){pos=m?end+m[0].length:end;continue}t+=src.slice(pos,e.getStart(sf))+r.t;pos=end}
        t+=src.slice(pos,n.getEnd()-1);const o1=src[n.getStart(sf)],c1=src[n.getEnd()-1];return ch?{t:o1+t+c1,ch:true}:{t:n.getText(sf),ch:false}}
      case K.BinaryExpression:{const op=n.operatorToken.kind;
        if(op===K.EqualsEqualsEqualsToken||op===K.ExclamationEqualsEqualsToken){const neg=op===K.ExclamationEqualsEqualsToken;
          if(n.right.kind===K.StringLiteral){const l=n.left.getText(sf);for(const q of seeds.cmp||[]){if(new RegExp(q.left).test(l)&&n.right.text===q.value&&!(q.is&&/\?\./.test(l))){return C(neg?!q.is:q.is)}}}
          const a=simp(n.left),b=simp(n.right);if('c' in a&&'c' in b){return C(neg?a.c!==b.c:a.c===b.c)}break}
        if(op===K.AmpersandAmpersandToken||op===K.BarBarToken){const and=op===K.AmpersandAmpersandToken;const a=simp(n.left),b=simp(n.right);
          if('c' in a){ if(!!a.c===and)return{...b,ch:true};return C(a.c==null?a.c:!and)}
          if('c' in b&&b.ch){ if(!!b.c===and)return{t:a.t,ch:true};if(typeof b.c==='boolean')return C(b.c)}
          if(a.ch||b.ch)return{t:a.t+src.slice(n.left.getEnd(),n.right.getStart(sf))+b.t,ch:true};return{t:n.getText(sf),ch:false}}
        if(op===K.QuestionQuestionToken){const a=simp(n.left);if('c' in a){const b=simp(n.right);if(a.c==null)return{...b,ch:true};return a}}
        break}
      case K.JsxExpression:{ if(!n.expression)break;const r=simp(n.expression);if(n.parent.kind===K.JsxElement||n.parent.kind===K.JsxFragment){if('c' in r)return{t:'',ch:true};
          if(r.ch&&/^\(?\s*</.test(r.t)&&/>\s*\)?$/.test(r.t)){let x=r.t.trim();if(x[0]==='(')x=x.slice(1,-1).trim();const k=ts.createSourceFile('x.tsx',x,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);if(k.statements.length===1&&k.statements[0].kind===K.ExpressionStatement&&/^Jsx/.test(K[k.statements[0].expression.kind]))return{t:x,ch:true}}}
        return r.ch?{t:'{'+r.t+'}',ch:true}:{t:n.getText(sf),ch:false}}
      case K.IfStatement:{const r=stmt(n);return r.drop?{t:'{}',ch:true}:r}
      case K.CaseClause:case K.DefaultClause:{ const st=n.statements;if(!st.length)break;const h=src.slice(n.getStart(sf),st[0].getFullStart());const r=stmts(st,st[0].getFullStart(),n.getEnd());return r.ch?{t:h+r.t,ch:true}:{t:n.getText(sf),ch:false}}
    }
    const r=gen(n);return pick(r)}
  const r=simp(sf);return r.ch?r.t:src}
let k=0;for(const f of args){try{k+=run(f)}catch(e){console.log('ERR',f,e.message)}}console.log('changed',k);
