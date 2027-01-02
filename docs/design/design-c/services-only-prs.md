# PRs that do not start design-c

The `pull_request` path filter in `.github/workflows/design-c.yml` decides whether the gate runs.
A PR that touches only `services/**`, or only other paths outside that filter, does not start it.

The merge line needs "Before and after, same fonts, audited (no secrets)" in the PR's own check list.
A `workflow_dispatch` run does not put it there: the run attaches to the commit, not to the PR's list.
Proof: run 53309982617 on #437 was green on the PR's head, and `gh pr checks` still did not show the gate.

This file is inside the filter. Adding it or changing it in the PR starts the gate as a normal PR run.
