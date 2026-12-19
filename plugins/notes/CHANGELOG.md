# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-19

### Changed

- The notes show in one place. `/note lista` used to draw the cards in the chat even with the
  board open beside it. It now opens the board, as `/note` does, and the chat gets the cards
  only where no pane shows.
- `/note ajuda` and the command's hint no longer list `lista`, which stays as another way to
  type `/note`.
- Cards: the note's text is drawn larger and its number, time and project smaller. The terminal
  has one text size, so there the text is bold instead. A blank line sets the text apart from
  those details, and the delete button shows `✕` in place of the word `apagar`.

## [0.1.2] - 2026-12-19

### Changed

- Where the board pane does not open, `/note` and `/note <text>` say why.

### Fixed

- No answer of `/note` goes to the model anymore. `/note lista`, and `/note` where no pane shows,
  used to put the notes in the conversation, and a hidden line said why the pane did not open.
- A failure now says what failed (saving, deleting or reading) and why, in place of
  `[object Object]`.
- The chat row of `/note` keeps the reason the board did not open, and the row of a failed
  `/note` or `/note lista` keeps the failure line. Both used to be replaced by the cards.
- A note written in another session shows in the cards and in the pane after `/note` or
  `/note lista`, and two sessions writing at the same time no longer lose a note.
- A failed delete or add from the board's buttons is said in a toast, where it used to pass
  unnoticed.
- The `nova` field of the board cuts a note at 2,000 characters, as `/note <text>` does.
- A deleted note's number is not given to the next note.

## [0.1.1] - 2026-11-12

### Fixed

- `/note` no longer says the board opened where no pane can show (the mobile app). There,
  `/note` and `/note lista` draw the post-it cards in the chat instead, and
  `/note <text>` says where to see them.

## [0.1.0] - 2026-11-12

### Added

- `/note <text>` adds a post-it to a board saved across sessions.
- `/note`, `/note lista`, `/note rm <n>` and `/note ajuda`.
- Post-it pane: colored cards with number, time and project, a `nova` field to add a note and an
  `apagar` button per note.
