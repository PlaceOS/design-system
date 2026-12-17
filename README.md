# PlaceOS design system

Use Node.js 24 and Bun 1.4.3. Run `bun install` and `bun start` from the repository root.
Open the [playground](http://localhost:4300/). It runs separately from Backoffice.
It does not need a PlaceOS account or backend.

Use the room editor to try the controls together. Switch between Compact,
Standard and Touch. Open the dialog and check the same controls in dark mode.
The editor keeps the last save in memory until you leave the example.
Reload the page to clear all changes.

## Typography

Open [Typography](http://localhost:4300/#typography). Use the complete font
token to keep the size, weight and line height together. For example, set
`font: var(--font-heading)` for a page heading. Use `--font-section` for
sections, `--font-body` for text, `--font-label` for labels, `--font-caption`
for hints and `--font-code` for code. Text sizes use `rem`. With a 16 px root
size, Standard body and button text is 14 px. At 24 px, it is 21 px.

## Spacing and sizing

Open [Spacing and sizing](http://localhost:4300/#sizing) and select a size.
Compact uses 32 px controls for dense tables. Standard uses 40 px controls
for forms. Touch uses 48 px controls for shared screens. Use multiples of
`--space` (4 px) to separate controls.

## Elevation and motion

Open [Elevation and motion](http://localhost:4300/#elevation). Use inset for
form values and flat for content. Use raised for buttons and action menu
triggers. The solid shadow is 2 px at rest and 3 px on hover. Select
**Actions** to see a floating menu. Select **Open dialog** to see an
elevated surface.

Choose a timing under **Motion**. The graph shows time from left to right
and progress from bottom to top. If reduced motion is off, the dot moves
once. Select **Replay** to repeat it. With reduced motion on, compare the
curves instead.

Each timing token in the table combines a duration and an easing function.
Load [tokens.css](tokens/tokens.css) and apply `.placeos-ui` to a parent.
For example, use `transition: width var(--layout)` for the sidebar.

| Token | Time | Use |
| --- | --- | --- |
| `--press` | 80 ms | Press a button |
| `--hover` | 120 ms | Lift a button or fade in new search results |
| `--menu-enter` | 160 ms | Open a menu or show bulk actions |
| `--navigate` | 180 ms | Show a page, move a tab indicator or display a message |
| `--layout` | 200 ms | Expand a section, move a widget or change a form step |
| `--dialog-enter` | 200 ms | Open a dialog or drawer |
| `--spring` | 230 ms | Change a selection or confirm success |
| `--chart` | 300 ms | Show a chart or a new value |

Update state immediately. Move focus as soon as the target renders.
Do not wait for a transition to end. Reduced motion sets the durations
to zero, so the browser can skip the transition. Keep unchanged results
still while the user types.

## Icons

Open [Icons](http://localhost:4300/#icons). Search for **wifi off** and
select the result. The gallery lists the PlaceOS subset. Import
`IconComponent` in the host component and load
[material-symbols.css](src/controls/material-symbols.css) with its two font
files. Put the accessible name on the control. The icon is decorative.

```html
<button btn class="square" type="button" aria-label="Edit room">
    <app-icon name="edit" />
</button>
```

Use `[name]="item.icon"` for a name that can change. A name outside the
subset loads the full font. The generator reads icon text,
literal `name` attributes and `icon` properties. For a name that comes only
from a lookup or function, add the name to `names` in the generator. Run
`python3 config/icon-subset.py` from the repository root with
`fonttools` and `brotli` installed. Commit the generated font and
[src/controls/icon-subset.ts](src/controls/icon-subset.ts) together.

## Buttons

Open [Buttons](http://localhost:4300/#buttons) and press an enabled button
to see the result. First [load the tokens](#use-the-tokens-in-another-app)
and add `placeos-ui` to the body. Load [controls.css](src/controls/controls.css)
after the tokens. Use a native button with the `btn` attribute.

```html
<button btn type="submit" class="primary">Save changes</button>
<button btn type="button">Cancel</button>
<button btn type="button" class="quiet">View details</button>
<button btn type="button" class="quiet destructive">Delete room</button>
<button btn type="button" class="danger">Delete room</button>
```

Use the quiet destructive button to open the confirmation. Use the red
danger button to confirm deletion. Disabled buttons stay flat.
Use `class="square quiet"` for an icon action in a row. Give the button
an accessible name.

To show press feedback, import [installRipple](src/controls/ripple.ts).
Call `const stop = installRipple(document)` once after the app starts.
Call `stop()` when you destroy the app. See [main.ts](src/main.ts).
Quiet buttons, links and menu items get a ripple. Add `ripple` to other
flat controls that can take keyboard focus. Reserve `::before` for the wave.
Raised buttons, disabled controls and reduced motion skip the effect.

Set [appTooltip](src/controls/tooltip.directive.ts) on the control it describes.
For example, use `appTooltip="Edit room"` on the edit button.
Hover over the control or move keyboard focus to it to show the tooltip.
Press Escape to hide it. The tooltip fades in place unless reduced motion is on.

## Form controls

Open [Form controls](http://localhost:4300/#fields). Clear **Room name**
and select **Save changes**. A field shows its error when it is invalid
and touched. On a failed submit, call `fields().markAsTouched()` before
you focus the first invalid field. For an Angular signal form, import
`FormField` and `FormFieldComponent` in the host component. Bind the
required `name` field as in the [room editor](src/patterns/room-editor.component.ts).

```html
<label class="field-label" for="room-name">
    Room name <span aria-hidden="true">*</span>
</label>
<app-form-field>
    <input id="room-name" [formField]="fields.name" />
    <div error>Enter a room name.</div>
</app-form-field>
```

Use `app-select` for a single value. For a search field with suggestions, use
`app-autocomplete`. Use a switch for an immediate change and a checkbox for a value that
requires a save. Use a recessed dropdown for a value and a raised
trigger for an action menu.

## Accessibility and inclusive design

Open [Accessibility and inclusive design](http://localhost:4300/#accessibility).
The sample form keeps your changes on this page only.

- Press Tab, then Enter on **Skip to main content** to bypass navigation.
  Use Tab and Shift+Tab to move between controls. Keep the focus ring visible.
  Use Space to change a checkbox and Enter to save.
- Clear **Display name** and save. Focus returns to the field. The error
  replaces the hint. With a screen reader, check that you hear the error.
  Enter a name and save again. Check that you hear the result once and
  that focus stays on **Save preferences** when you use that button.
- Set the preview text to **200%**. Check the full page with browser zoom
  and at a width of 320 CSS pixels. Keep labels and actions visible.
  Provide a button or menu option for each drag or swipe action.
- Select **Reduce motion** to remove motion in the form. The system setting
  takes priority. Check the page in high contrast mode. Use text or symbols
  with colour to identify status.
- Use **Edit colours** to try a palette override. Check both themes.
  The six samples use [WCAG 2.2](https://www.w3.org/TR/WCAG22/) AA contrast
  limits of 4.5:1 for normal text and 3:1 for required control indicators.
  These checks cover the listed colour pairs only. Test each complete task
  with a keyboard and a screen reader such as VoiceOver or NVDA.

## Internationalisation and localisation

Open [Internationalisation and localisation](http://localhost:4300/#localisation).
The two previews show one sample booking. The reference uses Australian
English. The translation starts in Arabic. Changes apply to this example only.
Select **Reset** to restore the initial settings.

- Change **Language** to switch the translation and text direction. Show each
  language name in its own language. Keep room names and codes in their
  original order. Use the language of each text block for screen readers.
- Select **Match language** to use the default regional format for the
  language. To keep a different format, select a region in the list or table.
  The region sets the date, time, number and currency formats.
- Select **Los Angeles** instead of **Sydney**. The date changes by one day.
  Both previews use the same instant. The price stays in AUD.
- Change the number of guests from zero to 12. Check the words for zero,
  one, two and three guests in Arabic. Use the language to select the plural
  form and the regional format to show the digits.
- Turn on **Long labels** and select **Français**. Check that you can read
  the full action on a narrow screen. Confirm the booking in one preview
  and edit it in the other.

In an app, keep complete messages in the translation files. Use the selected
locale first, then its base language, then Australian English. Keep user
preferences separate from the time zone of a building. Ask a fluent speaker
to check each translation in context before release.

## Content design and microcopy

Open [Content design and microcopy](http://localhost:4300/#content).
Select a pattern and compare **Original** with **Revision**. Edit the
revision to see the words in the control. A blank field uses the sample
wording. Try each action and check that the result matches its label.
The results are simulated. Each tab keeps its own draft until you leave
the page. **Reset** restores the sample for the current tab.

Write in plain Australian English. Use sentence case. Keep the same name
for an item across screens. Use a calm tone when a task fails.

- **Confirmations** identify the item and the effect of the action. Name
  both choices. For a booking, use **Keep booking** and **Cancel booking**.
- **Labels and hints** tell people what to enter and how the app will
  use the value. Keep the label visible after they enter a value.
- **Errors** name the task that failed and give a way to recover. Keep
  the message near the affected control or content.
- **Empty states** explain why a list is empty. Offer to clear active
  filters or show how to add the first item.
- **Success messages** identify what changed. Offer **Undo** only if the
  app can reverse the change.

Start action labels with a verb. Use **Select** for instructions that
work with touch, a mouse or a keyboard. Check the full text at Touch size
and in [other languages](http://localhost:4300/#localisation).

### Markdown and changelogs

Open [Content](http://localhost:4300/#content) and find **Markdown and changelogs**.
Load [markdown.css](src/controls/markdown.css) after the tokens. Apply
`markdown` to the article that contains the rendered HTML. The stylesheet
does not parse Markdown. Use your app's HTML sanitiser before insertion.

Add `changelog` to the article for release notes. Give each version heading
the class `release`. Put the version in a `span` and the date in a `time`.
Wrap each table in a `div` with the class `markdown-table`. Give the wrapper
and each wide `pre` a name, `role="region"` and `tabindex="0"` so keyboard
users can scroll them. See the [example](src/patterns/content.component.html).

## Empty states and progressive disclosure

Open [Empty states and progressive disclosure](http://localhost:4300/#empty-states).
The reception example holds up to eight visitors. Use sample details. Each
example replaces the list. No message, print job or parking request leaves
the page.

- **First use** gives one action. Select **Add visitor**. Only the visitor
  name is necessary for a standard visit.
- Open **Arrival options**. Select **Reserve parking** to show the vehicle
  registration field. Close the section. It keeps your choices and shows
  a summary. Save with a blank registration. The section opens and the
  registration field receives focus. Clear **Reserve parking** to exclude the
  registration from the visit.
- **No matches** keeps the search visible. Select **Clear search** to see
  all visitors in the selected view.
- **Waiting for arrivals** explains when the first record will appear.
  Select **View expected visitors**, then check in each visitor.
- **All checked in** confirms that the work is complete. Select **View
  checked-in visitors** to review the list.

Show an empty state only after the app loads the data. For a request in
progress or a failed request, use the [Feedback](http://localhost:4300/#feedback)
patterns.

## Offline and connectivity

Open [Offline and connectivity](http://localhost:4300/#connectivity).
The room monitor uses sample data. It does not change the network or a device.

- Select **Disconnect** to keep the last readings and their time on screen.
  Select **Reconnect** to get the current room status.
- Select **Pause updates** to show readings from 12 minutes ago while the
  network is available. **Refresh** gets new readings. Keep device controls
  disabled until the app has current data.
- Select **Disconnect**. Edit the room note (up to 200 characters).
  Select **Queue note**. **Cancel sync** keeps the text as a draft.
  The monitor saves only queued notes on recovery.
- Turn on **Fail next recovery** before you reconnect or refresh. The first
  attempt fails. Check that the note is still there, then select **Retry**.
- Select **Interrupt a command** to change the display power and lose the
  reply. Show **Unknown** until the device confirms its state. On reconnect,
  read the power state. Do not send the command again.

**Reset** or leaving this example cancels pending work and clears the sample
changes.

## Real-time updates and concurrent editing

Open [Real-time updates and concurrent editing](http://localhost:4300/#collaboration).
The sample booking starts with an unsaved title. Maya is a simulated teammate.
**Saved booking** shows the latest saved values and the version number.

- Select **Change setup**. The room setup changes. Your title stays in the
  editor. Select **Change title** to see a conflict.
- Compare your draft with the previous value and the value that Maya saved.
  Select **Use Maya’s** to accept her value. To combine the changes, edit
  your draft and select **Keep mine**. Repeat for each field that needs review.
- Select **Save booking** to save your changes. If Maya makes another change
  to the same field before you save, review the new value. If both values
  match, the review closes.
- Turn on **Delay updates** and select a change. You have five seconds to
  type or save. A live update keeps the cursor in the field. If you save
  that field first, Maya must review a different value before she can save it.

Both fields have a limit of 80 characters. **Reset** or leaving the example
cancels a pending update and clears all changes. The simulation runs on this
page only.

## Onboarding and contextual help

Open [Onboarding and contextual help](http://localhost:4300/#onboarding).
The example uses rooms in North Tower. It does not make real bookings.

- **First visit** offers three optional tasks. Choose a floor, save a
  favourite and confirm a booking in any order. Each task counts once.
  Removing a favourite or cancelling a booking keeps the task complete.
- **Skip for now** hides the checklist. You can still use all the controls.
  Select **Resume setup** to see your progress. The example keeps the
  checklist, floor, favourites and booking when you visit another page.
  **Reset** or a reload starts a new first visit.
- **Take a tour** shows one tip at a time. Select a checklist item to go
  directly to its tip. Use **Try it** to focus the highlighted control.
  **Back** and **Next tip** change the tip. Reading a tip does not complete
  a task. Press Escape to return to the control that opened the tip.
- **Help** answers questions about the current task. Select **Show me** to
  open a tip in the room list. If no rooms are visible, the tip shows how
  to clear the filters. If you have a booking, it explains how to change it.

Keep first visits optional. Let people do the work while help is open.
Give icon buttons accessible names. Make instructions available on touch
screens and with a keyboard. Keep the help entry available after setup.

## Form workflows

Open [Form workflows](http://localhost:4300/#workflows) to try a three-step
meeting request. Use sample data. The example keeps the request in memory
until you leave the page. It does not book a room or send an email.

- **Details** groups the meeting title and organiser email, then the room,
  headcount and time. The room sets the maximum number of attendees.
  Choose a one-hour slot from tomorrow through one year from today.
- **Services** uses checkboxes for optional services. Select **Catering**
  to set the menu and servings. The initial serving count matches the
  headcount. Clear the checkbox to omit the service. The draft keeps your
  answers if you select it again.
- **Review** shows what you will submit. Use **Edit** to change one section.
  If you reduce the headcount below the number of servings, the form takes
  you back to **Servings**. Select **Submit request** to see the local result.

Show progress and mark the current step. Allow users to return to earlier
steps without losing answers. Validate each step before moving forward.
Focus the first invalid field and link to each one from the error summary.
Use **Reset** to restore the sample values. If there are changes, confirm
before discarding them.

## File uploads and attachments

Open [File uploads](http://localhost:4300/#uploads) to try the meeting
attachment list. Uploads are simulated. The example keeps files in the
browser until you remove them, select **Reset** or leave the page.

- Drop files or select **Choose files**. **Try sample files** adds a meeting
  agenda and a room list. Each selection can contain up to five files.
- The list holds up to five PDF, JPG, PNG, CSV or TXT files of up to 5 MB each.
  Empty files and files with the same name and size as an existing item
  are rejected. An inline alert identifies problems. Valid files continue.
- Turn on **Fail next upload** before adding files. The first accepted file
  fails once. Use **Retry** to restart a failed or cancelled upload. Use the
  close button to remove a file and free a place in the list.
- Select a file name to preview an image or the first 8 KB of a text or CSV
  file. For a PDF, the dialog shows its name, size and a download link.
  Press Escape to close the dialog and return to the file.
- Show progress for each file. Keep **Cancel**, **Retry** and **Remove** next
  to the file they affect. Include the file name in each accessible label.

## Bulk imports and data validation

Open [Bulk imports and data validation](http://localhost:4300/#imports).
The sample has six rooms. Row 3 has no seats. Row 5 repeats a room name.
Changes stay on this page. Choosing another file, resetting the sample or
leaving the page clears the local import.

- Select **Import 4 rooms** to import the valid rows. **Issues** shows the
  skipped rows. Select **Download errors** to save the row numbers, values
  and reasons in a CSV file.
- Select **Edit** on row 3 and change **Seats** to 8. Give row 5 a unique
  name. **Apply changes** checks the row. Select **Import 2 rooms** to
  finish without repeating the first four. **Download imported rooms**
  saves a CSV with the corrected values.
- Select **Download template** or use a CSV from
  [Room exports](http://localhost:4300/#jobs). Select **Choose file**.
  Match each of the five fields to a different column. Check the first
  value under each selection. Extra columns are ignored. Once you import
  a row, the column mapping is fixed for that file.
- Use UTF-8 CSV or TSV with a header, 5 to 20 columns, up to 100 data rows
  and a file size up to 100 KB. Use unique headings of up to 60 characters
  and cells of up to 120 characters. Row numbers include the header and
  exclude blank records. If the file cannot be read, correct it or return
  to the previous preview.

The sample accepts North Tower and South Tower, floors 1 to 4, and 1 to
999 seats. Status can be **Available**, **In use** or **Offline**. Room
names have a limit of 40 characters. Other rows cannot use an imported room
name, even if they come first in the file. For the remaining names, the
first valid row in file order reserves the name.
Name checks ignore case and spaces at the start and end.

For spreadsheet use, the export adds an apostrophe to values that start
with `=`, `+`, `-`, `@` or an apostrophe. It marks each affected column,
for example `Room (PlaceOS escaped)`. Keep the column names and order
when you import an export again. The importer removes the added apostrophes.
For an error report, it also removes the generated row and issue columns.
The 100 KB limit applies to the decoded room data in these reports. The
file can include up to 20,000 additional bytes for report text and CSV formatting.

Older files have no marker. If you know an older export added an apostrophe,
remove that one apostrophe in the row editor. Keep literal apostrophes.

## People and permissions

Open [People and permissions](http://localhost:4300/#people) to manage
sample access to North Tower. The example keeps up to 20 people and
invitations in memory. It sends no email. Select **Reset** or leave the
page to restore the sample list.

- Search by name or email. Select **Active** to see who has access.
  Select **Pending** to see invitations that still need acceptance.
- Select **Invite person**. Choose a directory entry with the arrow keys
  and Enter, or enter an email address. Each address can appear only once.
  Show initials beside known names and a person icon for an email address
  without a name.
- Start with **Viewer**. Explain what each role permits before the user
  confirms it. **Viewer**, **Operator** and **Manager** are sample roles
  for this building. Use the roles and permissions of the host app.
- Open the row menu and select **Simulate acceptance** to give the person
  direct access. To withdraw a pending invitation, select **Cancel invitation**.
- Use **Change role** for direct access. Confirm **Remove access** with the
  name, role and building. Keep your own role and group roles read-only.
  Identify the group that controls an inherited role.

## Approval workflows and delegation

Open [Approval workflows and delegation](http://localhost:4300/#approvals).
The queue contains four sample bookings for North Tower. **Preview as**
changes whose actions you can try. No booking or message leaves this page.
Select **Reset sample** or leave the page to start again.

- **Open** shows requests that need a decision or a revision. Check the
  requester, room, time, capacity and reviewer. **Your turn** identifies
  requests that need your attention. On a phone, select **Requests** to
  return to the queue.
- Open **Team workshop**. The room seats 16 people. Approval is unavailable
  for 18 attendees. Select **Request changes**, explain the limit and send
  the request. Switch to Mia Nguyen, select **Revise request**, change the
  count to 16 and resubmit. Switch back to Avery Chen to approve.
- Open **Project planning** and select **Delegate**. Choose a reviewer and
  add an optional note. The requester and the original reviewer are excluded.
  Only the delegate can decide this request. The delegate cannot pass it
  on. A revision returns to the same delegate.
- Open **Client briefing**. As Avery Chen, select **Take back review** to
  end the delegation while the decision is pending. Alternatively, switch
  to Mia Nguyen to decide the request as the delegate.
- Use **Reject** for a final decision. Give a reason the requester can
  act on. Both rejection and confirmed approval move the request to
  **Closed**. The decision and the person who made it stay visible.
- **Request history** shows the two latest events first. Expand it for
  earlier submissions, revisions, notes and decisions. The sample keeps
  the last 20 events per request and limits each message to 280 characters.

## Activity and audit history

Open [Activity and audit history](http://localhost:4300/#activity) to review
sample changes to North Tower. The example uses seven read-only events.
It does not read the audit log of a live system.

- Show the latest event first. Group events by date in the local time zone.
  Show the name of the person or automation, the action, the affected item
  and the source. Use the same initials as the people list.
- Open an event to compare **Before** and **After** for each changed field.
  Keep the event ID and local time with the comparison. Open a second event
  to compare both. Use Enter or Space to open or close an event.
- Search for an event ID, a name, a field or a value. Combine the search
  with filters for type, actor and date. Select **Clear filters** to show
  all events. This keeps the expanded events open.
- Select **Export CSV** to download the matching events. Each changed field
  has one row. The event ID links rows from the same event. The file uses
  UTC timestamps. Disable the export when there are no matching events.

## Notifications and inbox

Open [Notifications and inbox](http://localhost:4300/#notifications) to
try five North Tower messages. All actions stay in the example. No reply
or acknowledgement goes to a person or a live system. Select **Reset** or
leave the page to restore the messages and preferences.

- Group unread alerts by topic in the notification centre. The bell counts
  unread alerts for enabled topics. Open the bell to check alerts. Open
  a message to mark it as read. Escape closes the panel.
- Group inbox messages by date, with the latest first. Use a dot, bold
  subject and accessible label to identify unread messages. Select
  **Unread** to filter the list. On small screens, select **Inbox** to
  return from the message to the list.
- Select **Preferences** to show or hide bookings, room alerts and access
  changes under the bell. Each switch takes effect immediately. The inbox
  keeps all messages, including unread messages from muted topics.
- Keep read status separate from the required action. **Mark all read**
  clears the unread indicators. It does not accept a meeting or acknowledge
  a room alert. Open **Project planning** to reply or change the response.
  Open **Paperbark is offline** to acknowledge the alert.

## Settings and preferences

Open [Settings and preferences](http://localhost:4300/#settings) to change
the sample settings for Banksia. The example keeps the draft, saved room
settings and personal preferences in memory as you move between pages.
Reload the page to clear them. No changes go to a live room.

- **Bookings** sets the default duration and check-in deadline. Expand
  **Advanced overrides** to change the time between bookings. Check the
  next available time in the booking preview.
- **Privacy** controls the meeting title and organiser name. The preview
  shows the effect of all pending room changes.
- Show the source of each value. **Inherited** follows North Tower.
  **Override** uses a fixed room value, even if it matches the current
  building default. Select **Use building default** in a field to remove
  that override.
- List unsaved changes across all sections. **Save changes** saves the
  room draft. **Discard** restores the last saved room settings.
- In **My view**, switches change the time format and location display
  immediately. Saving or discarding a room draft leaves these choices intact.
- **Use building defaults** asks for confirmation and removes all overrides
  from the draft. Review the result before saving. **Reset example** asks
  for confirmation and restores all sample values, including personal choices.

## Date and time

Open [Date and time](http://localhost:4300/#date-time) to try a local booking
for Banksia. **Apply dates** shows the result. It does not reserve a room.

- Use **Single date** for a booking on one day. Use **Date range** to select
  the first and last days. The tint shows the days between the two dates.
  Select **Start date** or **End date** to edit one end of a range. Press
  Escape to stop editing that date.
- The calendar starts on Monday. Select a date from today through one year
  from today. **Today** moves focus without changing the booking. Use the
  arrows to move by day or week, Home and End to move within a week, and
  Page Up and Page Down to change months. Hold Shift to change years.
  Press Enter or Space to select the focused date.
- The time fields use the device's time format. The example shows the local
  time zone and calculates elapsed time across clock changes. A time that
  the clock skips is invalid. If the clock repeats a time, the example uses
  the first occurrence. The end must be after the start.

## Scheduling

Open [Scheduling](http://localhost:4300/#scheduling) to compare three rooms
in North Tower. All bookings stay in memory until you leave the page.
**Undo** removes the last booking, including all its dates. **Reset** clears
all your bookings and restores the initial selection.

- Show the local time zone above the timeline. Each room shows availability
  for the full duration on the selected day. Adjacent bookings can share
  an end and start time.
- Select a room and a start time on the timeline or use the fields below it.
  Use Left and Right to move by 30 minutes. Home and End select the first
  and last possible start times. On small screens, scroll horizontally.
- In this example, rooms open at 9 am and close at 5 pm. A booking lasts
  30 minutes to 2 hours. Select **Daily** or **Weekly** for 2 to 8 dates.
  Each date must be within one year of today.
- Check all dates before saving a series. Mark each conflict and show the
  first one with its date and time. Suggest a start time only if it works
  for all dates in the same room. To try this, select **Weekly** with the
  initial settings. The second date has a conflict.

## Navigation

Open [Navigation](http://localhost:4300/#navigation) to explore North Tower.
The example starts in the Banksia room. Select **Book room** and confirm
the time. Open **Bookings** to find the room again. All bookings are local
to this example. They reset when you leave Navigation.

- Use the sidebar for the main sections. Highlight the active section on
  its child pages. Keep a name and a tooltip on each link when the sidebar
  shows only icons. In a narrow layout, open **Building menu**. Press Escape
  to close it and return focus to the button.
- Use links for destinations so that Back and Forward work. Breadcrumbs
  show the path to the page. Link the parents and leave the current page
  as text. Move focus to the new heading when the destination changes.
- Put the title, status and primary action in the page header. On a small
  screen, put the action below the title.
- Use [tabs](src/controls/tabs.component.ts) for related panels
  on one page. Give the tab row a name and associate the selected tab with
  its panel. Use Left and Right to change tabs, Home for the first tab and
  End for the last. Use segmented controls for view and mode changes.

## Locations and spatial navigation

Open [Locations and spatial navigation](http://localhost:4300/#locations).
Both sample towers use the same illustrative floor plan on four levels.
Each level has three rooms from the room directory and six sample desks.
The availability and directions are examples.

- Choose a building and level. Use **Rooms**, **Desks** or **Available only**
  to filter the list and map together. Search the current floor by name or
  desk code, such as `D04`. Changing floors clears the search and route.
- Select a space in either view. Both views highlight the same space.
  Show its name, status, location and capacity below the plan. Use a shape
  and a label for each status so that colour is optional.
- On a small screen, select **List** to search. Select a result to return
  to the map and focus its marker. **Clear search** shows nearby spaces.
- Use the arrow keys to move focus between visible markers. Press Enter
  or Space to select one. Use the zoom buttons to enlarge the plan, then
  drag or scroll to pan. Select the percentage to fit the plan again.
- Select **Show route** to trace a path from the lifts. Give the same
  directions in text. Selecting another space clears the previous route.

## Room and device controls

Open [Room and device controls](http://localhost:4300/#room-controls).
The example uses Banksia in North Tower. All commands run in the browser.
Select **Reset** to restore the initial settings and cancel pending commands.
Leaving the page also clears the simulation.

- Select **Meeting**, **Presentation** or **Video call**. Each scene sets
  the display source, volume, brightness and blind position. It turns on
  the display and lights and restores audio. Keep the temperature independent.
  Highlight a scene only when all its settings match.
- Use switches for power. Keep the last source and brightness when you
  turn a device off. Use **Mute** to silence the speakers and keep the volume
  setting. The illustration shows the display, lights and blinds.
- Show a value and unit for each slider. Use the arrow keys for small changes.
  For blinds, 0% means closed and 100% means open. Give users direct access
  to both positions. Show the current room temperature separately from the
  target. The example lets you set 18 to 26°C in steps of 0.5°C.
- Show a spinner next to the device until it responds. If the user changes
  the value again, keep only the latest request for that device. Other
  devices stay available.
- Turn on **Fail next command**, then change a setting. After 850 ms, the
  device rejects the command. Show its last confirmed state and the error.
  **Retry** sends the last request again. If a reply is missing, check the
  device state first. See [Offline and connectivity](#offline-and-connectivity).
- Turn on **Blinds offline**. Disable the affected controls and explain
  that scenes skip the blinds. **Reconnect** restores control. Select a
  scene again to apply it to the blinds.

## Touch panels and kiosk interfaces

Open [Touch panels and kiosk interfaces](http://localhost:4300/#kiosks).
The four screens use the same sample building. The clock stays at 10:15 am
so that you can compare the screens. The preview makes no real bookings,
changes no equipment and sends no messages.

Use the Touch size for shared screens. Give controls at least 48 px of
height, leave space between targets and show the result of each action.
Keep the room name, location and status visible from a distance. Use text
and an icon for each status. Keep meeting titles and names off public signs.

- **Room panel** shows Banksia and the next reservation. Select 15, 30 or
  45 minutes. The booking button shows the end time. You can extend the
  booking in 15-minute steps up to 11:00 am. Select **End early** to see
  the confirmation. **Keep booking** has focus first.
- **Controls** uses the [room controls](#room-and-device-controls) at
  Touch size. Changes stay in the panel when you switch screens. The
  Simulation controls below the panel let you test device failures.
- **Visitor kiosk** accepts the sample code `2468` from the keypad or a
  keyboard. Confirm the visit before check-in. After 40 seconds without
  input, hide the visit and ask if the visitor needs more time. Give them
  20 seconds to continue. Otherwise, clear the session. **Finish** clears
  the success screen immediately. It also clears after 8 seconds. Switching
  screens clears the visit at any step.
- **Signage** starts on Level 3. Book Banksia, then open Signage to check
  the updated status and end time. Each floor shows for 12 seconds. Put
  **Pause** and **Next floor** outside the public display. Start paused
  when the user prefers reduced motion.

## Mobile app layouts and interactions

Open [Mobile app layouts and interactions](http://localhost:4300/#mobile).
The preview shows a sample day in North Tower. Use the phone or select an
example in **Try the interactions**. **Reset** restores the sample bookings,
saved rooms and button position. Leaving the page also resets the preview.

- Keep the main destinations at the bottom of the screen. Give each one
  an icon and a label. Select **Spaces**, save a room and find it in
  **Saved**. Select the room to book it.
- Keep the main action within reach. Move **Book** to the left or right
  to try it with either hand. Keep it clear of the scrolling list and
  leave space below the navigation for the device's system gestures.
- Use a bottom sheet for a short task. Select **Book** and choose a room
  and a 30-minute slot. The example offers six times. It disables times
  that overlap your bookings. Keep the action visible as the options scroll.
- Swipe a booking left to show **Cancel**. Swipe right to hide it. A swipe
  alone must never cancel a booking. Tap the row to open the same action
  from the booking details. Ask for confirmation before releasing the room.
- Drag the sheet handle down, tap the backdrop, select **Close sheet** or
  press Escape. Keep keyboard focus inside the open sheet. When it closes,
  return focus to the control that opened it or to **Book** if the control
  is gone.

## Search and discovery

Open [Search and discovery](http://localhost:4300/#search) to try the
examples. Select **Search** in the header or press **⌘K** or **Ctrl+K** on
any page to open the command palette.

- Search by page title, room name, building or floor. Type `>` to show only
  commands. For example, type `> dark` to find the dark mode command.
- Use the arrow keys to move through results. Press Enter to open a result
  or run a command. Escape closes the palette and returns focus.
- A room result opens **Tables** with a name filter. In a form, use
  [autocomplete](src/controls/autocomplete.component.ts) to select
  a value on the current page. Try **Level 3** in **Meeting room** and select
  **Banksia**. Select **View in table** to leave the form.
- **Recent items** shows the last five distinct pages and rooms opened from
  search. Select **Clear all** or reload the page to clear the list. The
  example keeps this history in memory. It does not store queries or commands.

## Lists

Open [Lists](http://localhost:4300/#lists) to compare list items and
choose a room for eight people. Changes stay on this page.

### List item anatomy

Use medium weight for the primary text. Use one line when the name alone
identifies the item. Choose the style of the second line by its purpose.

- Keep the same text size and colour for essential details. Use regular
  weight and let the text wrap. The room capacity, meeting time and reason
  for a cancellation must stay visible.
- Use muted text for extra context. If you shorten it, give people a way
  to read it in full. Select **Narrow** and expand **Alex Smith** to see
  the full department and location. On small screens the list already
  fits the screen.

Use an avatar, thumbnail or icon to help people identify the item. Put
the time, status or action at the end of the row. Move the time or status
below the text if there is too little space.

### Choose a list format

- Group related choices under a heading. Use a checkbox for each room so
  people can select more than one. Search by room or building. A search
  hides rooms that do not match and keeps the shortlist. Keep the search
  field and result count above the scrolling list.
- Use a numbered list (`ol`) when the order matters. Use the arrow buttons
  to move a room. Keep focus on the button and announce the new position
  to screen readers.
- Use a description list (`dl`) for the details of one item. **First choice**
  shows the room at the top of the shortlist. Use
  [Tables](#tables-filters-and-pagination) to compare values across rooms.
- Use bullets (`ul`) when the order does not matter. For navigation, make
  each row a link, as in **Related patterns**.

Put the floor and capacity below the room name. Keep
the full row inside the checkbox label so people can tap anywhere on it.

Clear all the checkboxes to see an empty shortlist. Search for a room
that does not exist to see the other empty state. **Clear search** shows
the rooms again and returns focus to the search field.

## Tables, filters and pagination

Open [Tables](http://localhost:4300/#tables) to try the 24 sample rooms.
Search by room name and combine the building and status filters. Select a
column heading to sort all matching rooms. Select it again to reverse the
order. On a narrow screen, use **Sort by** instead.

Choose 5, 10 or 25 rows per page. A filter, sort or page size change returns
you to page 1. **Clear filters** keeps the sort order and page size.
The `--table-row-height` token sets the minimum row height to 48 px in
Compact, 56 px in Standard and 64 px in Touch. Rows grow to fit wrapped text.
Let the table shrink to one row when only one result matches. Set a maximum
height for the results. When the rows exceed it, scroll them under the column
headings. Keep filters and pagination outside this area.

### Select rooms and apply actions

Select a row with its checkbox. The header checkbox selects or clears the
current page. A dash means that you selected some rows on that page.
Use **Select all** to include matches on other pages. Sorting and pagination
keep the selection. A search or filter change clears it.

**Bulk actions** applies to the selected rooms across pages. The menu at the
end of a row applies only to that room. Both menus let you export a CSV file
or change the status. The confirmation lists only the rooms that will change.
Select **Undo** to reverse the last status change. All 24 sample rooms reset
when you leave the page.

## Saved views and personalisation

Open [Saved views and personalisation](http://localhost:4300/#views).
**Available now** shows the largest available rooms first. Open the view
menu to see favourites, other views, their owners and your default.

- Change the search, building, status, sort order or rows per page.
  Select **Columns** to hide or move columns. Room stays first. If you
  hide the sorted column, the table sorts by room name.
- **Modified** identifies temporary changes. **Revert** restores the
  saved settings. **Save changes** updates a view you own. To keep the
  original, select **View actions** and then **Save as new view**.
- **Save as** creates a private view. Use a unique name of up to 40
  characters. Each profile can own up to eight views in this example.
  **View actions** also lets the owner rename or delete a view.
- Select the star to add a view to your favourites. **Make default** opens
  that view next time you visit this page or switch to this profile.
  Each view opens with current results on page one and no rows selected.
- Select **Share** and confirm. In **Preview as**, select **Mia Chen**.
  Open the shared view from the view menu. Mia can change her filters,
  save a private copy and choose her own favourites and default.
- Switch back to **You**. Confirm changes to a shared view before they
  apply to both profiles. Select **Shared** and then **Stop sharing** to
  remove access. A profile that loses its default returns to **All rooms**.
  Private copies stay available.

The two profiles are local samples. Sharing sends no messages. Saved
views and preferences stay in memory when you change pages. Unsaved
filters and sample room edits do not. Select **Reset sample** or reload
the page to restore both profiles.

## Data visualisation

Open [Data visualisation](http://localhost:4300/#data-visualisation) to
compare bookings and room use in North Tower. The example uses four weeks
of sample data. Each room is available for eight hours per day.

- Choose **7 days** or **14 days**. Both periods end on the last complete
  Sunday. Each card shows a total and the change from the preceding period
  of the same length. The small line shows the daily trend for that metric.
- Use a line chart for changes over time. Keep the scale fixed when you
  hide a series. Select a legend item to hide or show its line. At least
  one series stays visible.
- Hover over a day or tap it for exact values. Use Tab to enter the chart.
  Use Left and Right to move one day, Home and End to reach the first and
  last days, and Escape to close the tooltip.
- Use horizontal bars to compare rooms. Start at zero. Show the occupied
  hours, available hours and percentage for each room.
- Open **Daily data** for all values and totals, including hidden lines.
  Label each column with its unit. Use row and column headers.
- Use `--chart-1`, `--chart-2` and `--chart-3` for data series. Keep colours
  consistent across views and give each line a distinct marker and stroke.
  Set chart colours for each theme in **Colours** and export the tokens.

## Dashboards

Open [Dashboards](http://localhost:4300/#dashboards) to customise the
North Tower example. The cards, charts and table use the sample data from
**Data visualisation**. **Room status** shows a separate snapshot. It stays
the same when you change the reporting period.

- Select **Edit layout**. Drag a widget by its handle or use its arrow buttons
  to move it one place earlier or later. The keyboard follows the same order.
- Choose a width of one, two or three columns in the widget header. The grid
  shows up to three columns. On a phone, each widget fills one row. The wider
  layout keeps your width settings.
- Select **Add widget** to see the widgets that are not on the dashboard.
  Select the close button on a widget to remove it. You can add it again.
- **Reset** puts the default widgets in the draft. **Cancel** discards the
  draft. **Save layout** requires at least one widget. The saved layout stays
  in memory until you leave the example.

Add `DashboardComponent` and `WidgetDirective` from
[dashboard.component.ts](src/patterns/dashboard.component.ts) to the host
component's `imports` array. Use one template for each widget.

```html
<app-dashboard>
    <ng-template appWidget="Room status" [columns]="2">
        <p>Two rooms are available.</p>
    </ng-template>
</app-dashboard>
```

Give it a unique name. Set `columns` for its initial width. Set `optional` to
`true` to put it in the add menu on first use. Keep each widget usable at its
narrowest width.

## Dialogs, drawers and confirmations

Open [Dialogs and drawers](http://localhost:4300/#overlays). Save a change in
one editor and open the other to see the same room. The page uses sample data.
Leave the page to reset the room.

- Use a centred dialog for a short task. Put focus on the first field.
- Use a drawer to keep the page in view during a longer task. The drawer fills
  narrow screens. The form scrolls between the header and the action buttons.
- If there are unsaved changes, **Cancel**, the close button, Escape and a
  click on the backdrop open the same discard prompt. **Keep editing** keeps
  the draft. Immediate changes to the preview switch do not need a prompt.
- Use [confirmAction](src/patterns/confirmation.component.ts) for a decision. Name the item
  and the effect. Use a specific action label. Put the safe choice first.
  Stack the actions when the dialog is narrow. When an action affects more
  than one item, focus the title so people can review the list from the start.
  When the trigger disappears, move focus to the next useful action. In the
  deletion example, this is **Restore room**.

## Undo and recovery

Open [Undo and recovery](http://localhost:4300/#recovery). The example
uses five saved room searches and a sample calendar. Select **Reset sample**
or leave the page to clear all changes. Rooms and bookings do not change.

- Select **Delete** for a search. It moves to **Recently deleted**.
  The toast names the search. Select **Undo** to return it to its original
  position with the same filters. Cancelling permanent deletion keeps the
  current Undo action until it expires. When hover and focus both leave
  the toast, its five-second timer starts again.
- Delete two searches. **Undo** applies to the latest deletion. Select
  **Restore** to recover either search, even after the toast closes.
  Keyboard focus moves to the restored search.
- Check the expiry date and days left. **Jump to next expiry** advances
  the sample calendar to the first deadline. All searches due on that date
  expire together. The message names them. If you restore a search and
  delete it again, it gets a new 30-day window.
- Select the bin icon beside **Restore** to delete a search permanently.
  The confirmation names the search and explains what you will lose.
  **Keep search** has focus. Press Escape to cancel. If you confirm, the
  search leaves both lists and the toast has no **Undo** action.

Use the recovery period that the service supports. The 30-day window
applies only to this sample. Keep a route to recovery outside the toast.
For an irreversible action, ask for confirmation before making the change.

## Long-running tasks and background jobs

Open [Long-running tasks and background jobs](http://localhost:4300/#jobs).
The queue uses the sample room directory. You can download a real CSV for
each completed export. Reset, reload or close the tab to clear the queue.

- Select a building and **Start export**. While the app finds rooms, show
  the current step. When the count is known, show the number of rooms
  processed and the percentage complete.
- Select a different building and **Queue export**. The example keeps
  one job for each of the three choices and runs one job at a time.
- Select **Pause** to keep progress and let the next job start.
  **Resume** puts the job at the end of the queue. **Cancel** discards
  partial work. **Restart** starts that export from the beginning.
- Turn on **Fail next export** before starting an export. It stops halfway.
  Select **Retry** to continue from the last completed room.
- Select **View room table** to leave the page. A toast reports success or
  failure without moving focus. Select **View jobs** in the toast or use
  the job count in the header to return.
- Select **Download** to save the CSV. Select **Remove** to clear the entry
  and allow a new export for that building.

Keep results and recovery actions available after the notification closes.
For operations that cannot resume, explain which work a retry will repeat.

## Feedback

Open [Feedback](http://localhost:4300/#feedback) and select a directory state.
**Loading** holds the skeleton rows in place for inspection. **Refresh** runs
a two-second example. Keep existing results visible during a refresh.
Set `aria-busy="true"` on the results during loading or refresh. Set it to
`false` when the request ends. Keep the status message outside the results.
Add `floating` to [app-progress-bar](src/controls/progress-bar.component.ts)
and set `mode="indeterminate"` when the total is unknown. Give it a label.
Set `position: relative` on the section and leave room at the bottom for
the bar. **Cancel** returns to the previous state. In **Error**,
select **Retry**. In **Empty**, select **Load sample rooms**.

- Keep an inline alert next to the item that needs attention. Give the user
  a way to fix a problem. For an empty list, explain how to get started.
- Use a toast for a short update. The [toast outlet](src/controls/toast-outlet.component.ts)
  shows the three newest messages. Focus or hover keeps a toast open.
  The five-second timer restarts when both leave. Errors have no timer.
  Keep a focused action in view until focus leaves the stack or its toast
  closes. Otherwise, show the newest message. If it is taller than the
  scroll area, show its first line. Make the scroll area focusable when
  messages overflow. Pause all toast timers while this area has focus.
- Use a spinner when the total is unknown. Use skeletons when the layout
  is known. Respect the reduced motion preference.
- Use a progress bar when the total is known. Select **Start sync** to try
  the 24-room example. You can pause, resume or repeat it.

The request and sync use local timers. Leaving the page stops the timers and
removes the example toasts.

### PlaceOS alert and toast standard

Use a full-height 36 px icon strip and a matching 1 px border. Mix 10% of
the strip colour into the surface. Keep the message in the normal text
colour. Keep inline alerts flat. Give toasts a solid 2 px shadow and centre
the stack at the bottom of the screen.

Select **Export CSS** on [Feedback](http://localhost:4300/#feedback) to get
the message styles and both sets of theme tokens with your changes. If your
app already loads the tokens, import [messages.css](src/controls/messages.css) directly.
Add `placeos-ui` to the body. Load Rubik Variable and use Material Symbols
Rounded for the icons. The app supplies the fonts and notification behaviour.

Use `info`, `success`, `warning` or `error` on the message. Give each message
a clear meaning in text. For example, use this markup with your icon component.

```html
<div class="inline-alert warning">
    <app-icon class="alert-icon">warning</app-icon>
    <span class="alert-message">One room is offline.</span>
</div>
<div class="toast-overlay">
    <div class="toast-stack">
        <div class="toast success">
            <app-icon class="toast-icon">done</app-icon>
            <span class="toast-message">Changes to Banksia were saved.</span>
            <button type="button">Dismiss</button>
        </div>
    </div>
</div>
```

Put `.toast-stack` in a bottom-centred overlay. The reference uses
[CDK Overlay](src/controls/toast-outlet.component.ts). For a plain HTML
host, put the overlay directly inside the `placeos-ui` body and add this
rule to the host stylesheet. The message styles let the toast receive clicks.

```css
.toast-overlay {
    position: fixed;
    inset: auto 0 0;
    display: grid;
    justify-items: center;
    pointer-events: none;
}
```

For animated messages, wrap `.toast-stack` in a `.toast-viewport` inside the
overlay. This keeps the bottom of the stack in place when older messages leave.
Connect **Dismiss** to the app's notification handler. Announce new messages
to screen readers once. Keep the user's focus on the current task.

## Use the tokens in another app

1. Open [Colours](http://localhost:4300/#colours). Keep the PlaceOS defaults
   or select a swatch to change it for the current theme. Select **Use vermilion**
   for the Backoffice primary colour (`#ce421b`). Switch themes and repeat to
   use it in both. Check the text contrast in each theme.
2. Select **Export tokens**. The CSS file includes both themes, your changes,
   the type scale, sizes, shadows and motion settings. For the defaults, you
   can also use [tokens.css](tokens/tokens.css) directly.
3. Load the CSS and the Rubik Variable and Fira Code Variable fonts in the app.
   Add `placeos-ui` to the body so that the page and its overlays share the
   same values. Add `theme-dark` to that element for dark mode.
4. Use the custom properties in the app's styles. The file contains no
   components or font files. It works without Angular.

```html
<body class="placeos-ui" data-density="standard">
    <section class="room">Banksia</section>
</body>
```

```css
.room {
    font: var(--font-body);
    color: var(--text);
    background: var(--surface);
    padding: calc(4 * var(--space));
    border: 1px solid var(--divider);
    border-radius: var(--control-radius);
}
```

Use `data-density="compact"` for 32 px controls, `standard` for 40 px or
`touch` for 48 px. Standard is the default.

## Add an example

- Put shared values in [tokens.css](tokens/tokens.css). Use [controls.css](src/controls/controls.css)
  for the controls and [reference.css](src/reference/reference.css) for the page layout.
- Use the [PlaceOS controls](src/controls) and
  [IconComponent](src/controls/icon.component.ts) for working examples.
  Keep actions local to the example.
- Add a page to `PAGES` in [reference.component.ts](src/reference/reference.component.ts).
  Use the page ID as the URL fragment. Choose one of these methods.
  - For a standalone example, add a `load` function to the page entry.
    See `uploads`. Use `inputs` for fixed values as in `dashboards`.
  - For a page with event bindings or custom markup, omit `load`. Import
    the component in the file and add it to the component's `imports`
    array. Add a matching case in [reference.component.html](src/reference/reference.component.html).
    See `search`.
- Check keyboard focus, reduced motion, both themes and all three sizes.

## Check the reference

Run `bun run lint` and `bun run build`. The build writes the
static site to `dist/design-system/browser`.

Run `bunx playwright install chromium webkit` once. Run `bun run test`
for Chromium. Run `bun run test --browser=webkit --grep "colour overrides|cancel restores|selection spans"`
to check the logo and control images in WebKit. The tests start a separate
server on port 4311.

## Publish the reference

This [repository](https://github.com/PlaceOS/design-system) is public.
Use sample data only. Keep credentials and customer data out of examples.

You need production deployment access to the `design-system` project
in the PlaceOS team on Vercel. After the checks pass, push the approved
commit to `main`. Use a clean checkout of that commit. Sign in to the
Vercel CLI. From the repository root, link the existing project and
publish with the settings in [vercel.json](vercel.json).

```sh
bunx vercel link --scope placeos --project design-system
bunx vercel --prod --scope placeos
```

Check the commit ID on the production deployment and open the
[public reference](https://placeos-design-system.vercel.app/).
