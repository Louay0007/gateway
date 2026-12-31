#!/bin/bash
# snaptest.sh <name>: full vitest suite on a copy-on-write snapshot, so editing can continue meanwhile.
S=/private/tmp/claude-501/s/262981852250/scratchpad; D=$S/snap-$1
test -e "$D" && { echo "snapshot exists"; exit 1; }
cp -cR ~/Workspace/zaino-agent "$D" && cd "$D" && npm run -s make-i18n >/dev/null && npx react-router typegen >/dev/null 2>&1
npx vitest run --maxWorkers=6 --reporter=dot --reporter=json --outputFile.json=$S/$1.json >$S/$1.log 2>&1; echo "exit=$?"
node -e 'const r=require(process.argv[1]);console.log("files",r.testResults.length,"tests",r.numTotalTests,"passed",r.numPassedTests,"failed",r.numFailedTests);for(const f of r.testResults){const b=f.assertionResults.filter(a=>a.status==="failed");if(f.status==="failed")console.log("FAIL",f.name.split("/snap-")[1]?.replace(/^[^/]+\//,""),b.map(a=>a.fullName).join(" || ").slice(0,300)||(f.message||"").slice(0,200))}' $S/$1.json
