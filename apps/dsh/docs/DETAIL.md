# Arbitrary UI preview

Open a data file in a DeepSeek Harness document tab and read it as a page instead of source text. The viewer menu in the file header offers **Arbitrary UI** for data, sound and picture files. Text files show tables, key/value cards, chips and charts; sounds play with a waveform and their lyrics; pictures show with their metadata.

With Better Sidebar installed, data, sound and picture files open directly as pages in its file window, and **Open in Arbitrary UI** in the file tree's menu or **Arbitrary UI** in the editor header opens any previewable file, markdown included, in a tab of its own. The viewer's switch in Settings → Side card turns it off and brings back the editable views.

Data and sound files default to Arbitrary UI. Markdown, picture, video and PDF files keep DeepSeek Harness's own preview as the default, and Arbitrary UI is an additional choice in the same menu.

Options, CSS, schemas and companions are read from beside the data file, within the Session's workspace: `<stem>.aui.json`, the folder's `aui.json` (including its matching `files` entries), `<stem>.css`, the schema named by `$schema` with the files its `$ref`s reach, and a sound's `.lrc` companion. Labels are worded in the aui file and follow the reader's language. The folder's options merge under the data's own; sidecars are read when the tab opens, so reopen the file after editing one.

A markdown page embeds data files and pictures beside it, and its path links open other workspace files in an Arbitrary UI tab at the heading the link names. Links to folders open the Files tab; links outside the workspace or to missing files aren't opened.

The toolbar above the file picks the view and display settings, as in VS Code, and keeps them for the next file. **Edit values** writes a changed cell or markdown block into the file, **Save view** writes the view's options into the aui file they came from, and **Read all** loads the rest of a file that opens as its first items. A file changed on disk since it was read is never overwritten: the change is refused with a message. Writes follow DeepSeek Harness's file permission for the Session.
