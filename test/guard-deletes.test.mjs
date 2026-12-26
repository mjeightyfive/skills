import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { reasonAgainst } from '../skills/preflight/scripts/guard-deletes.mjs';

// A made-up home folder. The commands below are only read by the guard, never run.
const home = realpathSync(mkdtempSync(join(tmpdir(), 'guard-')));
after(() => rmSync(home, { recursive: true, force: true }));
const scratch = join(home, 'Dev/scratch');
const task = join(scratch, 'shop/prices');
const project = join(home, 'Dev/shop');
const put = (path, text = 'x\n') => {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, text);
};
for (const f of ['copy/a.txt', 'run.log', '.hidden']) put(join(task, f));
put(join(scratch, 'shop/other/keep.txt'));
put(join(home, 'tmp/shot.png'));
mkdirSync(join(task, 'a'));
mkdirSync(join(task, 'b'));
put(join(scratch, 'claude/claude-501/s/1/scratchpad/x.txt'));
put(join(scratch, 'claude/claude-501/project/session/tasks/1.output'));
for (const f of ['Pictures/a.jpg', 'Music/b.mp3', 'Dev/other/file.txt', 'Dev/shop-old/file.txt', 'Library/x.plist']) put(join(home, f));
for (const f of ['src/old.ts', 'src/used.ts', 'lib/a.ts', 'lib/b.ts', 'mixed/kept.ts', 'edited.ts', 'staged.ts', 'flagged.ts', 'app/[id]/page.tsx', 'app/[id]/done.ts', 'app/i/page.tsx', "it's.ts", '.gitignore']) put(join(project, f), f === '.gitignore' ? 'dist\nmixed/*.log\n' : `${f}\n`);
// The made-up repository ignores the settings of the person who runs the tests, such as signed commits.
const git = (...args) => execFileSync('git', ['-C', project, '-c', 'user.name=a', '-c', 'user.email=a@example.com', ...args], { stdio: 'pipe', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null' } });
git('init', '-q');
git('add', '-A');
git('commit', '-qm', 'start');
git('update-index', '--assume-unchanged', 'flagged.ts');
put(join(project, 'edited.ts'), 'newer\n');
put(join(project, 'staged.ts'), 'newer\n');
put(join(project, 'app/[id]/page.tsx'), 'newer\n');
git('add', 'staged.ts');
for (const f of ['new.ts', 'dist/out.js', 'mixed/run.log']) put(join(project, f));
mkdirSync(join(project, 'empty'));
symlinkSync(project, join(task, 'link-out'));
symlinkSync(join(home, 'Pictures'), join(project, 'pictures-link'));

const reason = (command, options = {}) => reasonAgainst(command, { cwd: project, project, home, scratch, temp: [join(home, 'tmp')], env: {}, ...options });
const runs = (t, commands, options) => {
  for (const c of commands) assert.equal(reason(c, options), null, `should run: ${c}`);
};
const refused = (t, commands, pattern = /./, options) => {
  for (const c of commands) {
    const why = reason(c, options);
    assert.ok(why, `should be refused: ${c}`);
    assert.doesNotMatch(why, /could not read/, c);
    assert.match(why, pattern, c);
  }
};

test('a delete inside a task folder runs, however the path is written', (t) => {
  runs(t, [
    `rm -rf ${task}`,
    `rm -rf ~/Dev/scratch/shop/prices/`,
    `rm -r "${task}/copy/a b" && echo done`,
    `cd ${task} && rm -rf copy`,
    `cd ${task}\nrm -rf copy *.log`,
    `S=${task}; rm -rf "$S/copy" "\${S}/run.log"`,
    `export S=~/Dev/scratch/shop/prices && rm -rf $S/copy`,
    `for n in 1 2 3; do rm -rf "${task}/run-$n"; done`,
    `for f in ${task}/*.log; do rm "$f"; done`,
    `T=(${task}/copy ${task}/run.log); rm -rf "\${T[@]}"`,
    `rm -rf ${task}/{copy,run.log}`,
    `rm -rf ${task}/run-$(date +%s)`,
    `find ${task} -name '*.log' -delete`,
    `find ${task} -name '*.log' -exec rm -f {} +`,
    `find ${task} -type f -print0 | grep -z log | xargs -0 rm -f`,
    `find ${task} -type f | while IFS= read -r f; do rm "$f"; done`,
    `find ${task} -type d -exec sh -c 'rm -rf "$1/tmp"' _ {} \\;`,
    `(cd ${task} && rm -rf copy); ls src`,
    `rsync -a --delete src/ ${task}/copy/`,
    `bash -c "rm -rf ${task}/copy"`,
    `bash <<'EOF'\nrm -rf ${task}/copy\nEOF`,
    `git -C ${task}/copy clean -fdx`,
    `rmdir ${scratch}/shop`,
    `rm -rf ${scratch}/claude/claude-501/s/1/scratchpad/x.txt`,
    `rm ${task}/link-out`,
    `D=$(mktemp -d ${task}/try.XXXXXX); cp -R src "$D"; rm -rf "$D"`,
  ]);
});

test('a command that deletes nothing runs', (t) => {
  runs(t, [
    'pnpm verify',
    'grep -rn "rm -rf /" docs',
    `echo "rm -rf ~" > ${task}/notes.txt`,
    `cat > ${task}/clean.sh <<'EOF'\nrm -rf ~/Pictures\nit's here\nEOF`,
    `cat <<EOF > ${task}/x\nrm -rf ~/Pictures\nEOF\nls`,
    'ls # rm -rf ~/Pictures',
    'command -v rm',
    // More combinations than the guard follows, with no delete among them.
    `A=(${Array.from({ length: 60 }, (_, i) => i).join(' ')}); for b in "\${A[@]}"; do for c in "\${A[@]}"; do echo "$b$c$b"; done; done`,
    'git rm --cached src/old.ts',
    'git clean -nd',
    `find ~/Pictures -name '*.jpg'`,
    'mv src/old.ts src/new-name.ts',
    `rsync -a src/ ~/Pictures/`,
    `cp -R src ${task}/`,
    `ssh studio 'ls ~/Music'`,
    `git commit -m "$(cat <<'EOF'\nDon't rm -rf /anything\nEOF\n)"`,
  ]);
});

test('a delete outside scratch is refused, however it is written', (t) => {
  refused(t, [
    'rm -rf ~/Pictures',
    'rm -rf ~/Pictures/*',
    'rm -f "$HOME/Pictures/a.jpg"',
    '\\rm ~/Pictures/a.jpg',
    '/bin/rm -f ~/Pictures/a.jpg',
    'command rm ~/Pictures/a.jpg',
    'sudo -u me rm ~/Pictures/a.jpg',
    'timeout 5 rm ~/Pictures/a.jpg',
    'FOO=1 rm ~/Pictures/a.jpg',
    'env FOO=1 rm ~/Pictures/a.jpg',
    'ls || rm ~/Pictures/a.jpg',
    'if true; then rm ~/Pictures/a.jpg; fi',
    '{ rm ~/Pictures/a.jpg; }',
    'clean() { rm ~/Pictures/a.jpg; }; clean',
    'function clean { rm ~/Pictures/a.jpg; }; clean',
    'clean() { rm ~/Pictures/a.jpg }; clean',
    'echo $(rm ~/Pictures/a.jpg)',
    'echo "`rm ~/Pictures/a.jpg`"',
    'cat <(rm ~/Pictures/a.jpg)',
    'bash -c "rm -rf ~/Pictures"',
    'zsh -lc "cd ~ && rm -rf Pictures"',
    'eval "rm -rf ~/Pictures"',
    "bash <<'EOF'\nrm -rf ~/Pictures\nEOF",
    'bash <<< "rm -rf ~/Pictures"',
    'cat <<EOF\n$(rm -rf ~/Pictures)\nEOF',
    'cd ~ && rm -rf Pictures',
    'cd ~/Dev/other; rm file.txt',
    'cd ~/no-such-folder; rm new.ts',
    '(cd ~/Pictures; ls); cd ~; rm -rf Music',
    // The folder change ends with the ( ), so this is the project's own new.ts.
    `(cd ${task}; ls); rm new.ts`,
    'rm -rf ~/Dev/scratch/shop/prices/../../../other',
    'rm -rf ~/Dev/shop-old',
    'find ~/Pictures -delete',
    'find ~/Dev -name node_modules -exec rm -rf {} +',
    `find ~/Dev -name x -exec sh -c 'rm -rf "$1"' _ {} \\;`,
    'ls ~/Dev | xargs rm -rf',
    'find ~/Pictures -type f | xargs rm',
    'find ~/Pictures -type f | xargs -I{} rm {}',
    'find ~/Pictures | while read -r f; do rm "$f"; done',
    'for f in ~/Pictures/*.jpg; do rm "$f"; done',
    'for d in Pictures Music; do rm -rf ~/$d; done',
    'D=~/Pictures; [ -n "$X" ] && D=~/Dev/scratch/shop/prices; rm -rf "$D"',
    'rsync -a --delete src/ ~/Pictures/',
    'rsync -a --remove-source-files ~/Pictures/ /Volumes/Drive/',
    'git -C ~/Dev/other clean -fd',
    'node .agents/skills/drive/scripts/run-log.mjs -- rm ~/Pictures/a.jpg',
    "perl -e 'alarm 5; exec @ARGV' rm ~/Pictures/a.jpg",
    'pnpm dlx rimraf ~/Pictures',
    `git commit -m "$(cat <<'EOF'\nIt's done\nEOF\n)" && rm -rf ~/Pictures`,
    `rm -rf ${task}/copy ~/Pictures`,
    `rm -rf ${task}/copy && rm -rf ~/Pictures`,
    `rm -rf ${task}/link-out/dist`,
    `rm -rf ${task}/link-out/`,
  ], /outside the scratch folder|git cannot bring/);
});

test('a delete must be fine in every state the command can be in', (t) => {
  // An empty variable makes "$D"/* the whole disk.
  refused(t, [
    `OUT=${task} node build.mjs; rm -rf "$OUT"/*`,
    `D=${task} rm -rf "$D"/*`,
    `[ -d ${task} ] && D=${task}; rm -rf "$D"/*`,
    `if [ -n "$X" ]; then D=${task}; fi; rm -rf "$D"/*`,
    `D=$(mktemp -d ${task}/none/x.XXXX); rm -rf "$D"/*`,
    `S=${task}; bash -c 'rm -rf "$S"/*'`,
  ]);
  // The folder change may not happen, so dist can be the project's.
  refused(t, [
    `pnpm build && cd ${task}; rm -rf dist`,
    `if [ -n "$X" ]; then cd ${task}; fi; rm -rf dist`,
    `cd ${task}/none && tar xf x.tar; rm -rf dist`,
    `cd ${task}/none && git init -q; git clean -fdx`,
    `cd ${task} & rm -rf dist`,
    `work() { cd ${task} && node x.mjs; }\nrm -rf dist`,
    `while read -r x; do cd ${task}; done; rm -rf dist`,
    `cd ${task}/none || echo no; rm -rf dist`,
    `{ cd ${task} && ls; } 2>&1 | tail -5; rm -rf dist`,
    `if [ -n "$X" ]; then cd ${task}/a; else cd ${task}/b; fi & rm -rf dist`,
    `echo x | cd ${task}; rm -rf dist`,
    `for i in 1 2; do rm -rf dist; cd ~/Dev/shop; done`,
    `if ! cd ${task}/none; then rm -rf dist; fi`,
    `if cd ${task}/none; then echo yes; else rm -rf dist; fi`,
    `cd ${task}/none; rm -rf dist`,
  ], /git cannot bring/);
  refused(t, [
    `case "$1" in photos) D=~/Pictures;; *) D=${task};; esac; rm -rf "$D"`,
    `D=${task}; clean() { rm -rf "$D"; }; D=~/Pictures; clean`,
    `FILES=(~/Pictures/a.jpg); FILES+=(${task}/run.log); rm -f "\${FILES[@]}"`,
    `D=~; D+=/Pictures; rm -rf "$D"`,
    `F=~/Pictures; [ -n "$X" ] && F=-rf; rm "$F"`,
    `D=${task}/copy; for i in 1 2; do rm -rf "$D"; D=~/Pictures; done`,
    `D=${task}/copy; while sleep 1; do rm -rf "$D"; D=~/Pictures; done`,
    `D=~/Pictures; if true; then D=${task}; else D=${task}/a; fi; [ -n "$X" ] || D=~/Music; rm -rf "$D"`,
  ], /outside the scratch folder/);
  runs(t, [
    `cd ${task}/none || exit 1; rm -rf dist`,
    `cd ${task}/none || { echo no; exit 1; }; rm -rf dist`,
    `if cd ${task}/none; then rm -rf dist; fi`,
    `if ! cd ${task}/none; then echo no; else rm -rf dist; fi`,
    `if ! cd ${task}/none; then exit 1; fi; rm -rf dist`,
    `mkdir -p ${task}/new; cd ${task}/new; cp -R ~/Dev/shop/. .; rm -rf node_modules dist`,
    `mkdir -p ${task}/new && cd ${task}/new && rm -rf dist`,
    `if [ -n "$X" ]; then D=${task}/a; else D=${task}/b; fi; rm -rf "$D"/*`,
    `D=$(mktemp -d ${task}/x.XXXX); rm -rf "\${D:?}"/*`,
    `S=${task} D=$S/copy; S=${task}; D=$S/copy; rm -rf "$D"`,
    `S=${task}; export S; bash -c 'rm -rf "$S"/*'`,
    `typeset -x S=${task}; bash -c 'rm -rf "$S"/*'`,
    `S=${task}; bash <<EOF\nrm -rf $S/copy\nEOF`,
    `clean() { rm -rf "$1"; }; clean ${task}/copy`,
    `cleanup() { rm -rf ${task}/copy; }; trap cleanup EXIT; ls`,
    `for d in a b; do (cd ${task}/$d && rm -rf out); done`,
    `for f in ${task}/*.png; do rm -f "\${f%.png}.tmp"; done`,
    `cd ${task} && ls -t | tail -n +4 | xargs rm -f`,
    `pnpm build && cd ${task} && rm -rf dist`,
    `cd ${task}; for d in a b; do cd $d; rm -rf out; cd ..; done`,
    `ls -d ${task}/* | while read -r f; do for i in 1 2; do rm -rf "$f/$i"; done; done`,
    `{ cd ${task} && rm -rf dist; } 2>&1 | tail -5`,
    `pushd ${task} >/dev/null; ls; popd >/dev/null; rm src/old.ts`,
    `T=$(cd ${task} && pwd); rm -rf "$T/copy"`,
    `ln -s ~/Pictures ${task}/pics; rm ${task}/pics`,
    `cd ${task}/a; rm -rf ../copy`,
    `mv ~/tmp/shot.png ~/tmp/shot2.png`,
  ]);
});

test('a step counts as certain only when it cannot fail', (t) => {
  const inTask = (first) => `${first} && cd ${task}/copy; rm -rf dist`;
  refused(t, [
    // The folder was there, but the command deletes or moves it first.
    `rm -rf ${task}/copy; git clone ~/Dev/other ${task}/copy; cd ${task}/copy; rm -rf dist`,
    `(rm -rf ${task}/copy); cd ${task}/copy; rm -rf dist`,
    `while true; do cd ${task}/copy; rm -rf dist; cd ~/Dev/shop; rm -rf ${task}/copy; done`,
    `rm -rf ${task}/*; cd ${task}/copy; rm -rf dist`,
    `find ${task} -mindepth 1 -exec rm -rf {} +; cd ${task}/copy; rm -rf dist`,
    `mv ${task}/copy ${task}/old; cd ${task}/copy; rm -rf dist`,
    `pnpm build && mkdir -p ${task}/new; cd ${task}/new; rm -rf dist`,
    `cd ${task}/run.log; rm -rf dist`,
    ...['OUT=$(pnpm build 2>&1)', '(( n > 3 ))', '{ pnpm build; }', 'ok() { [ -f x ] || return 1; echo ok; }; ok',
      `mkdir ${task}/copy`, `echo x > ${task}/none/log`, '( pnpm build )', 'if pnpm build; then echo; fi'].map(inTask),
    'set -e; ls; set +e; cd ~/Dev/scratch/shop/prices/none; rm -rf dist',
    `set -e; work() { cd ${task}/none; rm -rf dist; }; work || true`,
    `! cd ${task}/none && rm -rf dist`,
    `cd ${task}/none || exit 1 | tee log; rm -rf dist`,
    `W=$(mktemp -d ${task}/x.XXXX); cd "$W" && rm -rf dist`,
    `if false; then ls; elif ! cd ${task}/none; then rm -rf dist; fi`,
  ], /git cannot bring/);
  runs(t, [
    `die() { echo "$1"; exit 1; }; cd ${task}/none || die "no"; rm -rf dist`,
    `D=$(mktemp -d ${task}/x.XXXX) || exit 1; rm -rf "$D"/*`,
    `D=$(mktemp -d ${task}/x.XXXX) && cd "$D" && rm -rf dist`,
    `D="$(mktemp -d ${task}/x.XXXX)" || exit 1; cd "$D"; rm -rf dist`,
    `rm -rf ${task}/{a,b}`,
    `W=${task}/run-$(date +%s); mkdir -p "$W" && cd "$W" && rm -rf dist`,
    `for d in ${task}/*/; do (cd "$d" && rm -rf dist); done`,
    `mkdir ${task}/new; cd ${task}/new; rm -rf dist`,
    `rm -f ${task}/*.log; cd ${task}/copy; rm -rf dist`,
    `S=~/Dev/scratch/$(basename "$PWD")/prices; mkdir -p "$S"; rm -rf "$S"`,
    `{ cd ${task}/none && ls; } || exit 1; rm -rf dist`,
    `echo x > /dev/null 2>&1 && cd ${task}; rm -rf dist`,
  ]);
});

test('when a cd can fail, the reason says so and how to write it', (t) => {
  refused(t, [`cd ${task}/none; rm -rf dist`, `cd ${task}/none; rm src/used.ts edited.ts`], /The cd before it can fail or not run.*Write the full path out and run it again$/);
  refused(t, [`cd ${task}/none; rm -rf Music`], /outside the scratch folder.*The cd before it can fail or not run/, { cwd: home });
});

test('a list, a wrapper or a trap hides no delete', (t) => {
  refused(t, [
    'run() { echo "+ $*"; "$@"; }; run rm -rf ~/Pictures',
    'retry() { n=$1; shift; "$@"; }; retry 3 rm -rf ~/Pictures',
    'CMD=(rm -rf ~/Pictures); "${CMD[@]}"',
    'CMD=(rm -rf ~/Pictures); $CMD',
    'CMD=(bash -c "rm -rf ~/Pictures"); "${CMD[@]}"',
    `A=(~/Pictures); A[2]=${task}/a; rm -rf "\${A[@]}"`,
    'CMD="rm -rf $HOME/Pictures"; $CMD',
    'del() { rm "$@"; }; del -rf ~/Pictures',
    'ARGS=(-rf ~/Pictures); rm "${ARGS[@]}"',
    `clean() { shift; rm -rf "$1"; }; clean ${task}/copy ~/Pictures`,
    `f() { set -- ~/Pictures; rm -rf "$1"; }; f ${task}/copy`,
    'F=(a); mapfile -t F < <(ls -d ~/Pictures/*); rm "${F[@]}"',
    `f() { local D=${task}/xcopy; echo hi; }; D=~/Pictures; f; rm -rf "$D"`,
    `A=${task}/copy; B=${task}/copy; for i in 1 2 3; do rm -rf "$A"; A=$B; B=~/Pictures; done`,
    "bash <<'EOS'\ncleanup() { rm -rf ~/Pictures; }\ntrap cleanup EXIT\nls\nEOS",
    "(cd ~; trap 'rm -rf Pictures' EXIT; ls)",
  ], /outside the scratch folder/);
  refused(t, [
    `trap 'rm -rf dist' EXIT; pnpm build || exit 1; cd ${task}/copy; ls`,
    `cd ${task}/copy; trap 'rm -rf dist' EXIT; cd ~/Dev/shop; pnpm build || exit 1; cd ${task}/copy; ls`,
    `D=${task}/a/b/c/d/e/f/g/h/i; while sleep 1; do rm -rf "$D/x"; D=$(dirname "$D"); done`,
    `cleanup() { rm -rf "$OUT"/*; }; trap cleanup EXIT; pnpm build || exit 1; OUT=${task}/out; ls`,
    `pnpm build && cd ${task}; mv ~/Pictures/a.jpg .`,
    'mv edited.ts src/used.ts; rm src/used.ts',
    'git mv edited.ts e2.ts && rm -f e2.ts',
    `pushd ${task}; pushd; rm -rf dist`,
    `ln -s ~/Pictures ${task}/pics; rm -rf ${task}/pics/`,
    `up() { rm -rf "$1"; up "$(dirname "$1")"; }; up ${task}/copy`,
  ]);
  runs(t, [
    `run() { echo "+ $*"; "$@"; }; run rm -rf ${task}/copy`,
    `retry() { n=$1; shift; "$@"; }; retry 3 rm -rf ${task}/copy`,
    `FILES=(${task}/run.log ${task}/copy); rm -rf "\${FILES[@]}"`,
    `bash <<'EOS'\nD=${task}/copy\ntrap 'rm -rf "$D"' EXIT\nls\nEOS`,
    `(D=${task}/copy; trap 'rm -rf "$D"' EXIT; ls)`,
    `D=$(mktemp -d ${task}/x.XXXX); trap 'rm -rf "$D"' EXIT; cd "$D" && pnpm test`,
    `cd ${task}; ln -s ~/Dev/shop/node_modules .; rm -rf copy`,
    'mv src/old.ts src/; rm src/used.ts',
  ]);
});

test('a delete in a short or rare form is found or refused', (t) => {
  refused(t, [
    'time (cd ~ && rm -rf Pictures)',
    'time { rm -rf ~/Pictures; }',
    'time -p rm -rf ~/Pictures',
    '/usr/bin/time -p rm -rf ~/Pictures',
    'rm() { echo no; }; command rm -rf ~/Pictures',
    `find ~/Pictures -type f -exec sh -c 'for f do rm "$f"; done' _ {} +`,
    'for f (~/Pictures/*.jpg) rm $f',
    'repeat 2 rm -rf ~/Pictures',
    '{ ls } always { rm -rf ~/Pictures }',
    'if [[ -d x ]] { rm -rf ~/Pictures }',
    'printf "rm -rf ~/Pictures/\\n" | sh',
    'printf "rm -rf %s\\n" ~/Pictures | sh',
    `A=(${task}/a); A[2]=~/Pictures; rm -rf "\${A[@]}"`,
    `A=(${task}/a); A[$n]=~/Pictures; rm -rf "\${A[@]}"`,
    `cd ${task} && fd -e jpg --search-path ~/Pictures -x rm`,
    'gunlink ~/Pictures/a.jpg',
    `f=${home}/Dev/scratch/shop-old/run/t1; rm -rf "\${f%-*}"`,
    `f=${home}/Dev/shop/x; rm -rf "\${f%/*}"`,
    'setopt extendedglob; rm -rf ^src',
    'rm -rf *~src',
    'bash -O extglob -c "rm -rf !(src|lib)"',
    `osascript -e 'tell application "Finder" to move POSIX file "/a.jpg" to trash'`,
    `ls ${task}/* | xargs rm -rf`,
    `echo "${task}/run.log $HOME/Pictures/a.jpg" | xargs rm -f`,
    `printf '%s\\n' "rm -rf ~/Pictures" | sh`,
    `ls ~/Pictures | sed 's|^|rm -rf ~/Pictures/|' | sh`,
    'for f in $(find ~/Pictures -type f); do rm "$f"; done',
    'while read -r f; do rm "$f"; done < <(find ~/Pictures -type f)',
    `D=$(ls -d ${task}/x* | head -1); rm -rf "$D"/*`,
  ]);
  runs(t, [
    'pnpm --filter web rm lodash',
    `grep -rl foo ${task} | xargs rm -f`,
    `while read -r f; do rm "$f"; done < <(find ${task} -type f)`,
    `for f in $(find ${task} -name '*.log'); do rm "$f"; done`,
    `for f in $(ls ${task}/*.log); do rm -f "$(dirname "$f")/x"; done`,
    `ls ${task}/*.log | xargs rm`,
    `time rm -rf ${task}/copy`,
    `git() { command git --no-pager "$@"; }; git log -3; rm -f ${task}/run.log`,
    `walk() { for f in "$1"/*; do if [ -d "$f" ]; then walk "$f"; else rm "$f"; fi; done; }; walk ${task}/copy`,
    `D=${task}/copy/; rm -rf "\${D%/}/dist"`,
    `for f in ${task}/*.log; do rm -f "\${f%.*}.tmp" "\${f%/*}/x"; done`,
    `rm -rf ${task}/^copy`,
  ]);
});

test('a delete that another command starts, or that sits in unusual shell, is found', (t) => {
  refused(t, [
    `trap "rm -rf ~/Pictures" EXIT`,
    `D=~/Pictures; trap 'rm -rf "$D"' EXIT; echo hi`,
    `ssh -o ConnectTimeout=5 studio 'rm ~/x'`,
    `ssh -p 2222 studio rm x`,
    `ssh studio 'bash -s' <<'EOF'\nrm -rf ~/Music/x\nEOF`,
    'pnpm --filter web exec rm -rf .next',
    'pnpm -r exec rm -rf node_modules',
    'pnpm -C ~/Dev/other exec rm -rf file.txt',
    'pnpm rimraf ~/Pictures',
    'corepack pnpm exec rm -rf ~/Pictures',
    'npx rimraf@5 ~/Pictures',
    `cd ${task}; rsync -a --delete copy/ ~/Pictures/ --exclude node_modules`,
    `rm -f ${task}/*.log(N) ~/Pictures/a.jpg`,
    `for f in ${task}/*(N) ~/Pictures/*(N); do rm -rf "$f"; done`,
    'rm -f *.(ts|png)',
    'fd -e jpg . ~/Pictures -x rm',
    'fd . ~/Pictures | xargs rm',
    '$SUDO rm -rf ~/Pictures',
    'DRY=; $DRY rm -rf ~/Pictures',
    `cat <<'EOF' | bash\nrm -rf ~/Pictures\nEOF`,
    'echo "rm -rf ~/Pictures" | sh',
    `echo "\${MSG:-it's fine}"; rm -rf ~/Pictures`,
    '(( n = 1 << 3 ))\nrm -rf ~/Pictures',
    `cd ${task}; rm -rf {copy,../../../../Pictures}`,
    'rm -rf ~/{Pictures,Music}',
    `cd ${task}; rm -rf {~/Pictures,~/Music}`,
    `ssh studio zsh -lc "'rm -rf ~/Music/x'"`,
    `bash - <<'EOF'\nrm -rf ~/Pictures\nEOF`,
    '\${DRY_RUN:+echo} rm -rf ~/Pictures',
    '$(which rm) -rf ~/Pictures',
    `find ~/Pictures | xargs -d '\\n' rm`,
    `bash <<'EOF'\nP="$HOME/Pictures/*.jpg"\nrm -f $P\nEOF`,
    `ln -s ~/Pictures ${task}/pics && rm -rf ${task}/pics/*`,
    `cd ${task}; ln -s ~/Pictures .; rm -rf Pictures/a.jpg`,
    `rm -rf ${task}/link-out/../other`,
    `cd ${task}; rm -rf link-out/../other/file.txt`,
    `find -L ${task} -delete`,
    `fd -L . ${task} -x rm`,
    `osascript -e 'do shell script "rm -rf ~/Pictures"'`,
    'mv ~/Pictures/a.jpg ~/tmp/',
    'clean() rm -rf ~/Pictures; clean',
    'clean () { rm -rf ~/Pictures; }; clean',
    'rm -f (new|x).ts',
    'case "$1" in (a) rm -rf ~/Pictures;; esac',
    'if (rm ~/Pictures/a.jpg); then echo; fi',
  ]);
});

test('a folder with brackets in its name is a name, not a pattern', (t) => {
  refused(t, ['rm "app/[id]/"*.tsx', 'cd "app/[id]" && rm *.tsx', 'for f in "app/[id]"/*.tsx; do rm "$f"; done', 'rm a*/"[id]"/*.tsx', `rm 'app/[id]/page.tsx'`], /git cannot bring/);
  runs(t, ['rm "app/[id]/"*.ts', 'rm app/[id]/page.tsx', 'rm a*/"[id]"/*.ts', 'rm app/[i]/*.tsx']);
});

test('text and previews that look like a delete run', (t) => {
  runs(t, [
    'cat > notes.md <<EOF\nUse \\`rm -rf ~/Pictures\\` first\nEOF',
    'cat > notes.md <<EOF\nUse \\$(rm -rf ~/Pictures) first\nEOF',
    `ssh -p 2222 studio "grep -c 'rm ' list.txt"`,
    "cat > notes.md <<'EOF'\nUse `rm -rf ~/Pictures` first, or $(rm -rf ~/Pictures)\nEOF",
    'rsync -an --delete src/ ~/Pictures/',
    'rsync -a --dry-run --delete src/ ~/Pictures/',
    'mv src/old.ts src/b.ts; rm -f ~/not-there',
    'git rm -n src/used.ts',
    `osascript -e 'display notification "delete done"'`,
    '[[ $x =~ ^(rm|mv)$ ]] && echo yes',
    `awk '{ if ($1 == "rm") print }' list.txt`,
    'case "$1" in rm) echo a;; (mv) echo b;; esac',
  ]);
});

test('moving something into scratch or to the Trash counts as a delete, because it goes with the folder', (t) => {
  refused(t, ['mv ~/Pictures/a.jpg ~/.Trash/', `mv ~/Pictures ${task}/`, `mv new.ts ${task}/`, 'mv ~/Pictures/a.jpg ./a && rm a']);
  runs(t, [`mv src/old.ts ${task}/`, `mv ${task}/copy ${task}/copy2`, `mv ~/tmp/shot.png ${task}/`]);
  refused(t, ['rm ~/tmp/shot.png', `D=$(mktemp -d); rm -rf "$D"`, 'D=$(mktemp -d -t x); rm -rf "$D"'], /macOS clears its own temporary folders/, { env: { TMPDIR: join(home, 'tmp') } });
});

test('the whole scratch folder, and what belongs to other tasks or open chats, stays', (t) => {
  refused(t, [
    `rm -rf ${scratch}`,
    `rm -rf ${scratch}/*`,
    `rm -rf ${scratch}/shop`,
    `rm -rf ${scratch}/shop/*`,
    `find ${scratch} -mtime +7 -delete`,
    `rm -rf ${scratch}/claude/claude-501`,
    `rm -rf ${scratch}/claude/claude-501/project/session`,
  ]);
});

test('a project file goes only when git can bring all of it back', (t) => {
  runs(t, ['rm src/old.ts', 'rm -rf src', 'git rm src/old.ts', 'rm lib/*.ts', `rm "it's.ts"`, `rm ${project}/lib/a.ts`, 'cd src && rm old.ts']);
  runs(t, ['rm -f nothing-here.ts', 'rm -f *.nothing', 'rmdir empty']);
  refused(t, ['rm edited.ts', 'rm staged.ts', 'rm new.ts', 'rm flagged.ts', 'rm -rf dist', 'rm -rf mixed', 'rm -rf .git', 'rm -rf .', 'rm -rf *', `rm -rf ${project}`, 'git clean -fd', 'rm pictures-link'], /git cannot bring|outside/);
  refused(t, ['rm -rf pictures-link/'], /outside/);
});

test('another project is protected, also when git could bring its file back', (t) => {
  refused(t, [`rm ${project}/src/old.ts`], /outside/, { cwd: join(home, 'Dev/other'), project: join(home, 'Dev/other') });
});

test('a path the guard cannot know is refused with advice, not called outside', (t) => {
  refused(t, ['rm -rf "$UNSET/x"', 'rm -rf $1', 'cd "$(git rev-parse --show-toplevel)" && rm x', 'while read f; do rm "$f"; done < list.txt', 'rm -rf ~someone/x', `rm -rf ${task}/$X/../../../../Pictures`], /Write the full path out and run it again$/);
});

test('deletes on another machine, and erasing a disk, are refused', (t) => {
  refused(t, [`ssh studio 'rm -rf ~/Music/x'`, 'ssh studio <<EOF\nrm -rf x\nEOF', 'rsync -a --delete src/ studio:site/'], /another machine/);
  refused(t, ['diskutil eraseDisk APFS X disk4', `osascript -e 'tell application "Finder" to delete file "a"'`]);
});

const guard = fileURLToPath(new URL('../skills/preflight/scripts/guard-deletes.mjs', import.meta.url));
const call = (input, env = {}) => spawnSync(process.execPath, [guard], { input: typeof input === 'string' ? input : JSON.stringify(input), env: { ...process.env, HOME: home, CLAUDE_PROJECT_DIR: project, ...env }, encoding: 'utf8' });

test('as a hook it answers deny with the reason, says nothing otherwise, and deletes nothing', () => {
  const no = call({ tool_name: 'Bash', cwd: project, tool_input: { command: 'rm -rf ~/Pictures' } });
  const { permissionDecision, permissionDecisionReason } = JSON.parse(no.stdout).hookSpecificOutput;
  assert.equal(permissionDecision, 'deny');
  assert.match(permissionDecisionReason, /Pictures, which is outside .* Do not try another way/);
  const unclear = JSON.parse(call({ tool_name: 'Bash', cwd: project, tool_input: { command: 'rm "$X"' } }).stdout);
  assert.doesNotMatch(unclear.hookSpecificOutput.permissionDecisionReason, /Do not try another way/);
  assert.equal(call({ tool_name: 'Bash', cwd: project, tool_input: { command: `rm -rf ${task}` } }).stdout, '');
  assert.equal(call({ tool_name: 'Read', cwd: project, tool_input: { file_path: '/x' } }).stdout, '');
  assert.ok(existsSync(join(home, 'Pictures/a.jpg')) && existsSync(join(task, 'run.log')));
});

test('a call the guard cannot read is refused', () => {
  assert.match(call('not json').stdout, /"deny"/);
});
