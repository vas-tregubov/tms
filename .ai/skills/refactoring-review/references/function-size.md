# Function Size

Identify functions genuinely handling multiple responsibilities. Assess responsibility count, natural boundaries, and whether extraction improves readability and reasoning.

Do not impose a rule that everything longer than 20 lines must be split. Do not fragment small understandable functions for length alone. Cite the boundary and explain the smallest useful extraction. Check captures, side effects, ordering, and errors; mark uncertain behavior preservation questionable.

For a useful extraction, name each proposed function, its responsibility and the
reason for its boundary. Show a concrete example of the original function as an
orchestrator when it clarifies the proposal; follow the skill's output rules.
