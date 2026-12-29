# document-preview Specification

## Purpose

Shows Word, Excel, PowerPoint, OpenDocument, RTF and other office documents inside Pi Roam's
File pane, in the browser, with the right renderer for each format and an honest message
when a document cannot be shown.

## Requirements

### Requirement: Office formats are recognised and offered a viewer
The system SHALL register, for every office document extension it supports, a file viewer that
`pi.files` offers in the File pane's viewers menu, and SHALL register the MIME type of each of
those extensions so the pane's foot and the download route name them correctly.

#### Scenario: Opening a DOCX
- **WHEN** a person opens a `.docx` file in the File pane
- **THEN** the pane shows the document viewer and renders the document's content

#### Scenario: Opening a legacy Word document
- **WHEN** a person opens a `.doc` file in the File pane
- **THEN** the pane shows the document viewer and renders the document's content

#### Scenario: Opening a spreadsheet
- **WHEN** a person opens a `.xlsx` or `.ods` file
- **THEN** the viewer shows the workbook, its sheets selectable, with cell text readable

#### Scenario: Opening a presentation
- **WHEN** a person opens a `.pptx` or `.odp` file
- **THEN** the viewer shows the slides in order, each slide's text readable

#### Scenario: Opening an OpenDocument text or rich text file
- **WHEN** a person opens a `.odt` or `.rtf` file
- **THEN** the viewer renders the document's text and structure

#### Scenario: Opening a PDF
- **WHEN** a person opens a `.pdf` file
- **THEN** the pane offers a Pi-rendered PDF viewer beside the browser's own viewer frame, with
  page navigation and text selection

#### Scenario: MIME type registered
- **WHEN** the File pane shows a `.docx` file's foot
- **THEN** the type shown is `application/vnd.openxmlformats-officedocument.wordprocessingml.document`

#### Scenario: Extension matching is case-insensitive
- **WHEN** a person opens `REPORT.DOCX`
- **THEN** the document viewer is offered, as it is for `report.docx`

### Requirement: A mis-typed Office package still previews
The system SHALL recognise an Office package by its content when the file's name does not say
it is one, so a file stored as `application/octet-stream` or `application/zip` that is really
a DOCX, XLSX or PPTX opens in the document viewer.

#### Scenario: ZIP-typed DOCX
- **WHEN** a person opens a file named `notes.zip` whose content is a Word package
- **THEN** the document viewer is offered and renders the document

#### Scenario: Archive that is not an Office package
- **WHEN** a person opens an ordinary `.zip` archive that is not an Office package
- **THEN** the pane does not attempt to render it as a document and falls back to its other
  viewers

### Requirement: The right engine loads only when needed
The system SHALL load each format's rendering engine only when a file of that format is
opened, and SHALL NOT require a network request to show a document.

#### Scenario: Opening a presentation does not load the spreadsheet engine
- **WHEN** a person opens a `.pptx` file in a fresh page
- **THEN** only the presentation engine's code is fetched

#### Scenario: Offline document view
- **WHEN** the page is loaded and a person opens a `.docx` file with no external network
- **THEN** the document renders from the plugin's own bundled assets

### Requirement: Oversized documents report their limit
The system SHALL refuse to render a document whose bytes exceed the engine's safe in-memory
ceiling and SHALL show a message saying the file is too large to preview, alongside the
download action.

#### Scenario: Document above the ceiling
- **WHEN** a person opens an office document larger than the configured limit
- **THEN** the pane shows a too-large message and the file stays downloadable

#### Scenario: Document at the ceiling
- **WHEN** a person opens an office document whose size equals the configured limit
- **THEN** the viewer attempts to render it

### Requirement: Encrypted documents say they need a password
The system SHALL detect a password-protected document and SHALL report that it is encrypted
rather than rendering an empty or broken view.

#### Scenario: Password-protected DOCX
- **WHEN** a person opens an encrypted `.docx`
- **THEN** the pane says the document is password protected and cannot be previewed

### Requirement: A rendering failure never leaves a blank pane
The system SHALL report a viewer status of shown or failed for every opened document, and
SHALL show a readable message with the download action when rendering fails.

#### Scenario: Corrupt document
- **WHEN** a person opens a `.docx` whose bytes are truncated
- **THEN** the pane reports the failure in text and keeps the download action available

### Requirement: The viewer declares only the permissions it needs
The system SHALL contribute the Content-Security-Policy sources its engines require (WebAssembly
compilation and blob workers) and SHALL NOT widen any other directive.

#### Scenario: Page policy after enabling the plugin
- **WHEN** the page's Content-Security-Policy is inspected with the plugin loaded
- **THEN** it allows `wasm-unsafe-eval` and `blob:` workers and no additional remote script origin
