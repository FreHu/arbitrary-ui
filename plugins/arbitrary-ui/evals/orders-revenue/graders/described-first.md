---
type: tool_order
before:
  tool: Bash
  input_match: '(arbitrary-ui|aui) report [^\s"]+\.csv(?![^|;&"]*--options)'
after:
  tool: Bash
  input_match: '(arbitrary-ui|aui) report [^\s"]+\.csv[^|;&"]*--options'
arm: with-only
---
