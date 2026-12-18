# The AWS account differs from the Terraform

**Issue:** labelled `infra-drift`, opened by the daily Drift workflow. The plan of one of the stacks is not empty: something in the account changed outside Terraform, or a merge is waiting for its apply.

## What to do

1. Open the run linked in the issue. The summary lists the resources and the attribute names that would change.
2. Decide which side is right:
   - **A change made by hand in the console that should stay:** write it into the Terraform in a pull request, so the plan is empty again.
   - **A change that should not have happened:** run the `Infra` workflow from the Actions tab and approve the apply; it puts the account back as the code says. Then find out who or what made it in CloudTrail's event history.
   - **A merge whose apply is still waiting for approval:** approve that run; nothing else to do.
3. Close the issue once the next Drift run comes back empty.
