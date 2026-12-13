---
type: tool_order
before:
  tool: Bash
  input_match: '(arbitrary-ui|aui) report [^\s"]+\.parquet(?![^|;&"]*--options)'
after:
  tool: Bash
  input_match: '(arbitrary-ui|aui) report [^\s"]+\.parquet[^|;&"]*--options'
arm: with-only
---
