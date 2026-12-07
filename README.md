# KP Call Queue v0.1.0
A free, local Chrome Manifest V3 extension for the Dialpad web app.

## Install in Chrome
1. Download the project ZIP (on GitHub: **Code → Download ZIP**). Extract it to a permanent local folder, such as `Documents/Dialpad-Extension`. Do not move, rename, or delete that folder after installation: Chrome loads the extension from it.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked**. Select the extracted folder that directly contains `manifest.json`, not the ZIP or its parent folder. Leave **KP Call Queue — Local Dialer** enabled.
4. Sign in to the Dialpad web app and open or refresh a page under `https://dialpad.com/app/`. Look for **KP Call Queue** in the bottom-left corner.

**Already using the extension?** Finish any active call and click **Export JSON** for a resumable backup. Update the extension files **in the same folder** and Chrome profile you already use. On `chrome://extensions`, click **Reload** on the existing extension, then refresh Dialpad. Do not remove the extension, clear the queue, or import a new list to apply this update. Check a known lead and callback in **View queue** before dialing again.

## Convert an Excel sheet to a lead list
1. Make a copy of the sheet with one contact per row and a phone column. Exclude opt-outs and any columns you don't need to share. Use an LLM approved for that contact data, or a local one.
2. Attach the sheet to that LLM, specify the worksheet name, and paste this prompt together with the example below:

   > Convert the specified worksheet into a JSON array, one object per nonblank data row, in the original order. Use the keys in the example. Set `sourceRow` to the actual Excel row number. Treat `phone` as text: preserve digits and any leading +; never guess a country code, fill in missing digits, or strip extensions. Use empty strings for missing fields. Do not invent contacts, notes, or call outcomes. Return only valid JSON, without Markdown fences or commentary.

   Example shape (fictional number; do not dial):

   ```json
   [
     {"sourceRow":2,"ownerName":"Alex Example","businessName":"Example Cabinetry","state":"Ontario","address":"","phone":"+14165550100","notes":""}
   ]
   ```

3. Save the result as `leads.json` (plain UTF-8 text). Compare its row count and phone numbers against the sheet, especially if Excel displayed numbers in scientific notation. `phone` is the only field needed to dial. Use 10-digit North American numbers, 11 digits starting with `1`, or international numbers starting with `+`. See [sample-leads.json](sample-leads.json) for a multi-row example.
4. In the widget, click **Upload JSON** and choose the file (up to 10,000 leads and 8 MB). **Import replaces the current queue; it does not append.** Export the old queue first and carry opt-outs forward before replacing it. Open **View queue** to check skipped, invalid, or duplicate rows before calling.
5. Start with **Auto-dial** off. With Dialpad idle, click **Call next**. After hanging up, add a note and choose an outcome. For a callback, enter a date and time in your computer's local time zone (or leave it blank), then click **Callback (CB)**. Check **View queue → Callback**. The time is for reference; it does not trigger a call. New scheduled times are exported in UTC.

## Use
- To start over, click **Clear queue and results** in the widget and confirm. This removes all local leads, including do-not-call records, call history, notes, callbacks, and data used for Excel exports. It turns off auto-dial and unlinks the working file without changing it or any downloaded files. Export first if you need a copy. Clearing is disabled during an active call.
- Upload a JSON file (see sample-leads.json for structure; all sample numbers are fictional placeholders, **do not dial them**). You can also use a JSON array of numbers or an object with a leads array.
- Turn on Auto-dial if you want automatic progression after recording each call. Click Start auto-dial or Call next to begin. Enabling auto-dial alone never places a call.
- The call popup opens at the prospect’s details: business, contact, state/province, address, phone, and other imported fields such as city and email. Scroll down to add an agent note and optional callback time. After hanging up, select an outcome to save. With auto-dial enabled, the next call opens at the new prospect’s details. There is no automatic hangup detection.
- View queue opens the full searchable/filterable table. Requeue records explicitly when required (not transferred or do-not-call). A callback is recorded but never automatically called at its scheduled time.
- Use **No answer** for any unanswered call. **Attempts** is a separate per-lead dial count in View queue, JSON exports (`attempts`), and the Excel **KP Results** sheet. Old numbered no-answer outcomes in saved queues and JSON backups become **No answer** without changing the recorded count. Voicemail remains a separate outcome.
- Export JSON gives you a resumable queue. Export XLSX creates a new workbook with KP Results, Call history and Summary. KP Results no longer has four numbered no-answer columns; match columns by header when copying into an older sheet.
- Chrome storage automatically saves every change. Normal file uploads cannot modify the source file. For a writable JSON file, use Link JSON file, then Open JSON & link or Save current as & link. The file is updated after every queue/outcome change when write permission is available; if permission is lost, Chrome remains the source of truth and the widget warns you. Use Reconnect and sync to restore file write access. Keep a backup.
- Reloading during a call marks it as requiring review and stops auto-dial. Verify that call has ended before recording its result. Dialer errors also stop auto-dial; you can explicitly requeue a failed lead if safe.

## Limits
- No paid API, back-end, Google API, automatic hangup detection, or admin changes.
- Uses three Dialpad selectors and the execCommand insertText method. If a required dialer control is missing or disabled after five seconds, dialing stops and a top-right error notification appears for three seconds. The failure remains recorded in the queue. Only dial when Dialpad is idle.
- Never makes a live test call. Queue and export tests and the simulated DOM integration test pass. The optional Chromium fixture is included but could not run here because a working browser binary was unavailable. Live Dialpad and native file picker permissions have not been verified. File-system linking depends on Chrome's permission support.
- Call counts represent clicks on Dialpad's call button, not confirmed connection counts. Complete outcomes manually and respect opt-outs.
- Strict phone-format validation is on. Use a 10-digit North American number (optionally prefixed with `1`), or an international number with `+` and 8–15 digits starting with a nonzero digit. Unsupported formats, including short numbers and extensions, are skipped on import. If a previously imported unsupported number is next in the queue, use **Skip** to move past it without dialing.
- Saved data is local to the browser profile. Removing the extension can erase its local queue; export a copy first.

## Tests
- `node tests/core.test.cjs` checks queue and XLSX generation.
- `node tests/mock-dom.test.cjs` exercises the widget and actual DOM selector adapter against a simulated document.
- Optional: install Playwright locally and set CHROME_PATH to your Chrome/Chromium executable before running `node tests/browser.test.cjs`. The fixture intercepts the Dialpad URL; it never makes live calls.
