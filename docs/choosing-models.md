# Choosing a model and effort

Use the model that gives the most quality for its share of your week, and stop at High effort.
Pay for more only when you name it.

## Which model runs by default?

Decide how hard the step is, then read its row in the
[generated effort table](models.md#planners-and-executors). The names there change when new scores
arrive, so this page does not repeat them.

| Question | If yes |
|---|---|
| Is the answer already decided, such as a rename or a finished plan? | Mechanical |
| Is there a clear request, and can a test prove it? | Standard |
| Is it unclear, spread over many files, or hard to undo? | Deep |

When you hesitate between two rows, take the cheaper one. Two failed tries are the reason to move
up.

## How much effort?

- **Low**, or the model's default, for Mechanical steps.
- **Medium** for Standard steps.
- **High** for chats, plans and Deep steps. It is the limit for every automatic route.
- **Extra High and Max** only when you ask for that run.

## When is an expensive model worth naming?

Astra, Fable, Extra High and Max never start on their own. Name one when at least one of these is
true:

- A mistake would be costly or hard to undo, such as a data migration.
- Two tries at High failed, and the brief was clear.
- You want a second company's model to check an important plan.

Say the model, the effort and the step: "Use Astra High to plan this". The request covers that step
only. The agent gives its cost first.

Astra can plan, find the cause of a failure or build a Standard step. It cannot build a Deep step,
even when you ask, because Claude Code's rules against risky commands do not apply in Codex. For a
Deep step, name Opus Max or Fable, or let Astra plan and Opus build.

## How does this stay up to date?

`node bin/cli.mjs models` fetches LiveBench and CursorBench and ranks the models again. Run it when
a new model comes out and before a large task. Four settings in
[data/models.json](../data/models.json) hold the pattern:

| Setting | What it decides |
|---|---|
| `qualityFloor` | A model needs at least 90% of the best score in its group. Mechanical steps have no minimum. |
| `maxEffort` | No automatic route goes above High. |
| `onlyWhenAsked` | These model families run only when you name them. |
| `olderVersionSaving` | An older version must cost at least 25% less to stay. |

[Updating](updating.md#what-changes-when-a-new-model-comes-out) lists the steps.
