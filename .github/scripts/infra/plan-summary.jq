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

def shows_attributes:
  . == "update" or . == "replace";

def replacement_cause:
  forced_by as $forced
  | if ($forced | length) > 0 then ", forced by \($forced | join(", "))" else "" end;

def describe:
  (.change.actions | verb) as $verb
  | (if $verb | shows_attributes then " (\(attributes))" else "" end) as $what_changes
  | (if $verb == "replace" then replacement_cause else "" end) as $why_replaced
  | "\($verb) \(.address)\($what_changes)\($why_replaced)";

def is_a_change:
  .change.actions != ["no-op"] and .change.actions != ["read"];

def count(action):
  map(select(.change.actions | index(action))) | length;

def count_updates:
  map(select(.change.actions == ["update"])) | length;

[.resource_changes[]? | select(is_a_change)] as $changes
| ($changes | count("create")) as $added
| ($changes | count_updates) as $changed
| ($changes | count("delete")) as $destroyed
| if ($changes | length) == 0 then
    "No changes."
  else
    ($changes[] | describe),
    "Plan: \($added) to add, \($changed) to change, \($destroyed) to destroy."
  end
