# SOLID and Antipatterns

Apply SOLID to actual responsibilities and contracts, not mechanically to every
function or component. Check each principle below; mark non-applicable principles
explicitly with a reason. For applicable principles give a verdict (satisfied,
partly satisfied or violated) supported by concrete classes/functions and callers.
For violations cite file/line, the demonstrated problem, practical consequences
and the smallest justified fix; do not infer violations from a principle's name.

- **S — Single Responsibility:** look for independent reasons to change within
  one unit, such as transport parsing, business decisions and persistence mixed
  together. Show which responsibilities change independently and cause coupling;
  function length or several steps in one cohesive operation is not proof.
- **O — Open/Closed:** inspect real variation points and repeated edits across
  unrelated consumers when adding a supported behavior. Show the existing change
  pressure and risk before proposing an extension seam; a switch or lack of a
  plugin system alone is not a violation.
- **L — Liskov Substitution:** where implementations share a contract, compare
  preconditions, postconditions, invariants, error behavior and side effects.
  Identify a caller that breaks when an implementation is substituted, including
  stronger input requirements or weaker guarantees. Do not require inheritance.
- **I — Interface Segregation:** find consumers forced to depend on operations
  they do not use, unsupported methods, or unrelated contract changes. Cite the
  affected consumers and a useful smaller boundary; a large interface alone is
  insufficient, and one interface per method is not the goal.
- **D — Dependency Inversion:** check whether high-level policy depends directly
  on volatile infrastructure details, making policy changes or deterministic tests
  harder. Show the concrete coupling and smallest seam at that boundary; do not
  require interfaces, DI containers or wrappers for stable, easily tested code.

Inspect God Objects, spaghetti code, unexplained magic numbers, copy-paste with
divergent maintenance, feature envy and hidden dependencies. Repetition, local
literals or file length alone do not prove a problem. Account for intentional
duplication and project dependency boundaries.

For each finding give severity, why it matters specifically here and concrete
maintenance/defect impact. Avoid new abstractions merely to satisfy a principle.
