# apply.sh seeds.json : fold + format + typecheck
S=/private/tmp/claude-501/s/262981852250/scratchpad; cd ~/Workspace/zaino-agent
node $S/fold.cjs --write $1 $(git ls-files src | grep -E "\.tsx?$" | grep -v "\.test\.") > $S/fold.log; grep -v "^W" $S/fold.log
npx prettier --write --log-level=error $(git diff --name-only --diff-filter=AM HEAD -- src | grep -E "tsx?$")
npx tsc --noEmit > $S/tsc.log; echo "all $(grep -c 'error TS' $S/tsc.log)"; grep "^src" $S/tsc.log | grep -v "\.test\." > $S/tsc-src.log; echo "src $(wc -l < $S/tsc-src.log)"
