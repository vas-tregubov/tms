# Input Tracing

Trace relevant external request params, POST bodies, headers, uploaded files, and external API data through transformations to use/sink.

For a full input audit, first inventory all external inputs within the agreed
scope, including fields/variants with distinct handling. For every entry report
its paths through transformations to each relevant sink, protection and result:
checked (protected or a demonstrated finding), not applicable (no relevant sink),
or not verified (where tracing stops and what evidence is missing). Cite source
and sink locations, and account for branches and indirect calls. Do not claim
full coverage from a few representative paths or expand beyond the chosen scope.

Record source/entry point, sink/use, validation, sanitization where needed, and risk if required protection is missing. Cite entry and sink locations, and account for existing pipes, schemas, guards, file/size limits, and output encoding.

Static types are not runtime validation. Validation and sanitization solve different problems; do not demand blanket sanitization. Do not invent payloads without sufficient code evidence. Mark untraceable paths not verified.
