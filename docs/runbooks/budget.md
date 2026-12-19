# Spending passed a share of the monthly budget

**Notice:** from AWS Budgets, at 50%, 80% or 100% of the month's ceiling, or when the forecast for the month passes it. The ceiling is `monthly_budget_usd` in `infra/bootstrap/variables.tf`.

## What to do

1. Open [Cost Explorer](https://console.aws.amazon.com/costmanagement/home#/cost-explorer), grouped by **Service**, for the current month. The account is linked to a student program's account, which alone can turn on cost allocation tags, so the bill cannot be split by the `Project` tag; the whole account is Archeion's anyway.
2. The usual causes:
   - **Data transfer out:** many downloads or a crawler pulling public links. The files bucket's metrics and the API's log show which links.
   - **The assistant's model:** the Claude API is billed outside AWS; this budget does not see it.
   - **A resource left behind:** a service in the list that no stack creates; Resource Groups → Tag Editor, searching for resources without the `Project` tag, finds it.
3. A forecast notice early in the month after a one-off cost usually settles by itself; check again a week later.
