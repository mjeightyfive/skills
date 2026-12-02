PLAN
Every percentage is a share of one plan's limits, so the plan travels with
it. Never assume one.
- Read the plan from <data>/subscriptions.json, which maps each tool to its
  plan ({"Claude Code": "Max 5x"}). When that has no entry for this tool,
  ask me once, offering Max 5x as the default, and save the answer there.
  Unattended, use Max 5x and say so.
- Estimates are on that one plan, in one column. When the tool reports a
  different plan, say so in one line in the first reply and keep the
  file's. The tool's percentages are readings of the real limits either
  way.
- Claude plans convert by their published multiples of Pro: Pro 1,
  Max 5x 5, Max 20x 20. A stage that took 10% on Pro estimates at 2% on
  Max 5x. Mark a converted figure's basis "scaled". Once three measured
  rows exist for this tool, model and plan, use only those.
- Other tools publish no multiples. Rows from another of their plans give
  relative sizes only.

CALIBRATION ROWS
<data>/usage-calibration.jsonl is one JSON object per line, shared by every
repo, tool and session. Estimates only improve if each estimate is paired
with what it actually cost, so a sample is two rows joined by id, and the
command line writes them: it fixes the keys, checks the types, and refuses a
bad row. From any repository run
  npx -y github:mjeightyfive/skills calibration <command>
or, from a local checkout of that repository,
  node <checkout>/bin/cli.mjs calibration <command>
Each command takes --file <path> to use another log.
- Before a stage starts, append its estimate row, copied from the plan file:
  calibration add estimate --json '{"repo": "skills", "task": "calibration
  learning", "stage": "step 2: add and pair", "tool": "<tool>", "model": "<model>",
  "effort": "medium", "limit": "5h window", "plan": "<plan>", "est_pct": [2, 4, 7], "est_min": [20, 35, 60],
  "basis": "guess", "note": ""}'
  It fills in kind, date and id, and prints the id. est_pct is % of the
  window and est_min the agent run time in minutes, each [low, likely,
  high] in that order. There is no "unknown": a stage without an estimate
  gets no estimate row, and its sample is lost.
- At the stage boundary, append its result row:
  calibration add result --json '{"covers":
  ["skills-20261202-calibration-learning-1"], "tool": "<tool>",
  "plan": "<plan>", "limit": "5h window", "window_pct_before": 19,
  "window_pct_after": 23, "cap_pct_before": 41, "cap_pct_after": 42,
  "duration_min": 38, "shared_account": false, "note": ""}'
  covers names one or more estimate ids. Stages that ran in parallel, or
  were not re-read in between, get one result covering all of them: their
  likely estimates summed against one measured change. duration_min is
  wall-clock minutes from the stage start to its boundary. A reading that
  was not taken is "unknown", never 0 and never left out.
- shared_account is true when another session ran on the account during
  the stage. The row stays valid but out of the ratios.
- Never write actual_pct. The command computes the actual as
  window_pct_after - window_pct_before. A change of 0 is below the
  reading's resolution and stays out of the ratios; after below before
  means the window reset mid-stage, and is not a sample.
- Keys outside the two sets are refused. Anything else (subagent tokens,
  context %, what distorted a reading) goes in note.
- The handoff gets an estimate and a result of its own, so the reserve
  becomes a measured figure.
- Before estimating, run
  calibration advise --tool <tool> --model <model> --plan <plan>
  It prints one line for usage and one for time: "scale estimates by 0.74
  (5 samples, Max 5x, measured)" or "too few samples (2 of 3): estimate as
  a guess and say so in basis", then the same for run time. Usage converts
  between plans as PLAN says and is marked scaled; time does not
  depend on the plan. Scale the new estimate by what it prints and copy the
  basis it names.
- calibration with no command checks the whole log, and reports estimates
  older than seven days that no result covers.
- Rows with no kind are legacy (est_pct_5h, actual_pct_5h, weekly_pct_*,
  or the older single row with actual_pct). They are counted and never
  fail the check, but they are not samples. Read them for relative sizes
  only.
