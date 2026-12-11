# What each key of a needs file checks

Read this when you write or change a needs file.

The probe refuses a needs file with an unknown key or field, or a value of the wrong type, with
exit 2. A typo can then never drop a check and let the task start.

| Key | Check | Fields |
|---|---|---|
| `tools` | Each tool is on the PATH at `min` version or later, or its `command` exits 0. | `name`; `min`, a version in quotes such as `"3.12"`; `version`, the flag that prints it, `--version` by default; `command`, a list of words, used instead of `min`, `version` and `host`; `host`, to check on that machine; `install`, the fix to print. A plain string is a `name`. |
| `ssh` | Each host answers a non-interactive SSH login (`BatchMode`) within 5 seconds. | `host`; `lan: true` for a host on the local network. A plain string is a `host`. |
| `urls` | Each URL answers an HTTP request within 10 seconds. List every host a download needs. | `url`; `lan: true`. A plain string is a `url`. |
| `volumes` | Each folder or mounted drive can be listed, and one file in it can be read. Seeing it is not enough. An empty folder warns, and an empty one under `/Volumes` fails. | `path`. A plain string is a `path`. |
| `secrets` | Each secret file exists, is yours, and no other user can read it; or each variable is set. The value is never read. | `path` or `env`, one of them. A plain string is a `path`. |
| `disk` | The disk holding `path` has `minGB` free. | `minGB`; `path`, `.` by default. A plain number is `minGB`. |
| `files` | Each file is not open in any process and has no `-wal` or `-journal` file beside it, so a copy is consistent. | `path`; `host`, to check on that machine. A plain string is a `path`. |
| `git` | The branch is checked out, each ref resolves, and with `clean: true` the tree has no uncommitted changes. | `repo`, `.` by default; at least one of `branch`, `refs` and `clean`. |
| `gate` | The repository's gate command passes on the untouched tree. | `command`; `cwd`; `timeoutMinutes`, 20 by default; `allowFail`. A plain string is a `command`. The probe stops every process the command started when the command ends, at the time limit, or when the probe itself is stopped. The command runs without a terminal, so it cannot ask for input. |
| `usage` | The window's used share, plus the task's `estimateHigh`, plus the `reserve`, stays under 100 %. | `name`; `estimateHigh`; `reserve`, 8 by default. The used share comes from `--usage-used`, from `command` and `pattern`, or from `usedPercent`; set only one of the last two. `pattern` is a regular expression with one group around the number. The group must capture a plain decimal, such as `40` or `40.5`; anything else counts as no match. `timeoutSeconds` is the time limit for `command`, 120 by default, and cannot be set with `usedPercent`. As with the gate, every process the command started is stopped with it. A `command` that exits non-zero, runs past that limit or cannot start gives no reading, whatever it prints. So does a reading outside 0 to 100. `usedPercent` takes a number from 0 to 100, and `--usage-used` a plain decimal such as `40` or `40.5`. `usedPercent` is a fixed reading that goes stale, so prefer the other two. `--usage-used` sets only the first window, so each later window needs `command` and `pattern`. A window with no reading fails under `--mode unattended` or `run.unattended`, and warns otherwise. |
| `run` | An unattended run has a hard end and an end a few minutes after its final report. | `deadlineMinutes`; `idleExitMinutes`; `unattended: true` checks it without `--mode unattended`. |
| `sleep` | The machine will not sleep during the run. Unattended runs check it always. | `true`. |
