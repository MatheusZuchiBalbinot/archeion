# Spending passed a share of the monthly budget

**Notice:** from AWS Budgets, at 50%, 80% or 100% of the month's ceiling, or when the forecast for the month passes it. The ceiling is `monthly_budget_usd` in `infra/bootstrap/variables.tf`.

## What to do

1. Open [Cost Explorer](https://console.aws.amazon.com/costmanagement/home#/cost-explorer), grouped by **Service**, for the current month, and filtered by the `Project` tag set to `archeion`.
2. The usual causes:
   - **Data transfer out:** many downloads or a crawler pulling public links. The files bucket's metrics and the API's log show which links.
   - **The assistant's model:** the Claude API is billed outside AWS; this budget does not see it.
   - **A resource left behind:** something outside Terraform shows untagged; `Project` filtered out shows what it is.
3. A forecast notice early in the month after a one-off cost usually settles by itself; check again a week later.
