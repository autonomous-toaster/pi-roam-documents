# document-editing Specification

## Purpose

Lets a person make changes to an office document in Pi Roam's File pane and save them back to
the same file on the machine, where the engine and the person's access allow it.

## Requirements

### Requirement: Editable formats offer editing
The system SHALL offer editing for an opened document when its format has an in-browser engine
that can write the format back, and SHALL NOT offer editing for a format that can only be
viewed.

#### Scenario: DOCX is editable
- **WHEN** a person opens a `.docx` file with write access
- **THEN** the viewer offers to edit its content and save it

#### Scenario: XLSX is editable
- **WHEN** a person opens a `.xlsx` file with write access
- **THEN** the viewer offers to edit cells and save the workbook

#### Scenario: PPTX is editable
- **WHEN** a person opens a `.pptx` file with write access
- **THEN** the viewer offers to edit slide content and save the presentation

#### Scenario: CSV is editable
- **WHEN** a person opens a `.csv` file with write access
- **THEN** the viewer offers to edit it as a sheet and save it back as CSV

#### Scenario: A view-only format offers no editing
- **WHEN** a person opens a `.pages`, `.key`, `.numbers` or `.vsdx` file
- **THEN** the viewer shows the document and offers no editing

### Requirement: Saving writes the same file
The system SHALL save an edited document to the exact path it was opened from, SHALL NOT
create a second file beside it, and SHALL report when the save succeeded or failed.

#### Scenario: Save after an edit
- **WHEN** a person edits a `.docx` and chooses Save
- **THEN** the bytes at that path are replaced by the edited document and the pane reports the
  save succeeded

#### Scenario: Save failure
- **WHEN** the upload route refuses the save (a lost hold, the disk full)
- **THEN** the pane reports the failure and the person's edit stays in the viewer

### Requirement: Saving requires write access
The system SHALL offer Save only when the person may write to the file's machine and folder
through the place, and SHALL NOT show the edit affordance otherwise.

#### Scenario: Read-only access
- **WHEN** a person with only Read on the machine opens a `.docx`
- **THEN** the viewer does not offer editing or Save

#### Scenario: Lost access mid-edit
- **WHEN** a person loses write access while editing
- **THEN** the next Save is refused and the pane reports it

### Requirement: A refused save leaves the original untouched
The system SHALL ensure a failed or refused save leaves the original file's bytes unchanged.

#### Scenario: Failed save
- **WHEN** a save fails before the file is replaced
- **THEN** the original file's bytes are unchanged

### Requirement: The viewer warns about unsaved changes
The system SHALL indicate when the open document has unsaved edits and SHALL ask before
discarding them.

#### Scenario: Closing with unsaved edits
- **WHEN** a person switches to another file with unsaved edits
- **THEN** the viewer warns that the edits would be lost and allows cancelling the switch
