# CLAUDE.md

What an agent working in this repository reads first. The rules are short, so there's a song to learn them by. It plays on while you read and edit, and in the status bar once you open something else.

```music
claude-md/read-me-first.wav
claude-md/read-me-first.lrc
claude-md/context-rings.frag
```

The picture over the song has one choice more than usual, **context-rings**: a visualizer written as a shader, beside the song in `claude-md/context-rings.frag`.

## Before you change anything

- Read the `AGENTS.md` of the package you're in. It says where things are and how to test them.
- Look at `git status`. Changes you didn't make are someone else's work: build on them, don't undo them.
- A running dev server is shared. Use it; don't start another.

## While you work

- Run the specs of what you changed, not the whole suite. The suite is for the end.
- Say what you expect before you measure, and measure before you optimize.
- A new spec should fail without your fix. Break the code once and watch it fail.
- Name a thing for what it does, not for how it feels or what it replaced.

## Committing

- Stage files by name. Never `git add -A` or `git add .`
- One commit for each change, on main. Never push unless you're asked to.
- The subject says what the reader now sees, not what the code does.

## Writing it down

- No counts that go stale ("180 tests") and no weeks ("a two-week build"). Name a step for what it delivers.
- Docs describe how things are now. How they used to be belongs in git history.

## When you're done

Say what changed, the checks you ran and their result, and what you couldn't run and why.
