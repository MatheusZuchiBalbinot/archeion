# A Terraform plan as one line per resource it changes: what happens to it and, for an update or a replacement, the
# names of the attributes whose value changes, leaving out the ones AWS only computes. Never a value: the Infra
# workflow's log is public.

def verb:
  if . == ["create"] then "create"
  elif . == ["update"] then "update"
  elif . == ["delete"] then "destroy"
  elif . == ["delete", "create"] or . == ["create", "delete"] then "replace"
  else join("/")
  end;

def changed_attributes:
  (.change.before // {}) as $before
  | (.change.after // {}) as $after
  | (.change.after_unknown // {}) as $unknown
  | [($before + $after) | keys[] | select($before[.] != $after[.] and $unknown[.] != true)]
  | unique;

def forced_by:
  [.change.replace_paths // [] | .[][0] | tostring] | unique;

# An update whose values are all known only after apply: Terraform reads them again once what they cite exists.
def attributes:
  (changed_attributes | join(", ")) as $names
  | if $names == "" then "values known after apply" else $names end;

def describe:
  (.change.actions | verb) as $verb
  | "\($verb) \(.address)"
    + (if $verb == "update" or $verb == "replace" then " (\(attributes))" else "" end)
    + (if $verb == "replace" and (forced_by | length) > 0 then ", forced by \(forced_by | join(", "))" else "" end);

def count(action):
  map(select(.change.actions | index(action))) | length;

[.resource_changes[]? | select(.change.actions != ["no-op"] and .change.actions != ["read"])] as $changes
| if ($changes | length) == 0 then
    "No changes."
  else
    ($changes[] | describe),
    "Plan: \($changes | count("create")) to add, \($changes | map(select(.change.actions == ["update"])) | length) to change, \($changes | count("delete")) to destroy."
  end
