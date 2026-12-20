# Internship Coach demo

Use Node.js 22.18 or newer. Run `npm ci` once on a fresh checkout. From the project root, start the app with

```sh
npm run dev -- --hostname 127.0.0.1 --port 3000
```

Open [the demo](http://127.0.0.1:3000/demo) or choose **Try the demo with sample data** on the [homepage](http://127.0.0.1:3000/). Look for **Demo · Sample data**. Use the same browser and address throughout the presentation.

**Before presenting**, choose **Reset → Reset demo**. This clears demo drafts, saved comparisons, coaching progress and submitted copies. It leaves the regular workspace and downloaded files alone. Choose **Internship Coach** to return to the demo home without resetting. Refreshing loses personal edits and the current CV. The browser can keep fictional saved copies and checklist progress unless storage is blocked.

## Start with the film club

1. Choose **I’m not sure where to start → Use example → Continue → Picking colors and fonts**. Show the poster and the Graphic Design Intern posting. It asks for one work sample.
2. Choose **Compare this example → Confirm and compare**. Read the evidence, then choose **Use this project in my CV → Add to CV**. Only the confirmed contribution goes into Projects.
3. In Studio, choose **Ask AI → Use example**. This supplies the number of posters and the tool. Choose **Preview suggestions → Shorter → Apply change**. On phones, switch to **Preview**.
4. Choose **Print / Save as PDF**. Select the browser’s PDF destination or cancel the print dialog to continue presenting.

## Try the CV editor on its own

Start from a reset demo. Choose **Create a CV**. Studio opens with Salma’s fictional CV. Under Projects, choose **Use example** or type “Made posters for movie nights.”

Choose **Ask AI → Use example → Preview suggestions → Detailed → Apply change**. Choose **Undo → Ask AI → Shorter → Apply change**. Switch between Classic, Studio and Column to show the same accepted line. On phones, use **Edit** to return to the fields. **CV options** also offers a blank CV and links to the regular workspace in a new tab.

## Turn a learning gap into evidence

Choose **Coaching → Excel chart → I haven’t done it yet**. Show the receipts, the CSV download and the two Microsoft Support guides. Snacks cost 300 of the club’s 600 MAD.

Choose **Start project → Load completed example**. Review Salma’s reflection, check **I confirm this describes my own work**, then choose **Review evidence → Add to profile & CV**. The approved line appears in the Events Intern CV.

## Review an application and practice API testing

1. Choose **Samples → Atlas Studio → Auto Mode**. Beside Node.js, choose **Make changes → Use example → Preview changes**. Show how the CV and letter change while the API testing note stays private.
2. Try **Cancel**. Repeat the edit and choose **Apply changes**, then **Undo**. Repeat and apply once more.
3. Choose **Finish application → Download both**. The text file contains the accepted CV and letter. Choose **Mark as submitted elsewhere → Confirm submission elsewhere** to lock a demo copy. Nothing is sent.
4. Choose **Practice API testing → All saved roles** to see eight internships. Close the dialog. Four roles require API testing and two prefer it.
5. Choose **See suggested project → Start project** for T01. Check the first task and choose **Save & pause → Load completed example**. Review the output, check the contribution box and choose **Review evidence → Add to profile & CV**. Compare the new Lantern Code CV with the unchanged Atlas Studio copy.

## Compare an internship in Guided Mode

1. Choose **Compare an internship → Use example link → Import posting → Guided Mode → Confirm posting**.
2. Choose **Describe projects → Use example project → Continue to review → Confirm experience → Compare requirements**.
3. In the Node.js row, choose **Clarify or correct → Use example clarification → Preview change → Confirm change**. React stays supported. Optional AI integration still has no evidence.
4. Choose **Continue to decision**. Select **Yes** for eligibility and dates, check the deadline box, choose **Prepare application → Use example reason and action → Record decision → Save comparison**.
5. Use **Copy summary** as a guest. To demonstrate reopening, choose **Create account → Save as Salma → Open saved comparison**. With storage available, reload and choose **Open saved comparison** again.

## What runs locally

The demo simulates imports, account access, parsing, AI suggestions and submission tracking with fictional examples. Selecting a PDF in Guided Mode leaves it on the device. Paste relevant text to review it. Downloads use the current data. Only the two learning links open external sites, when selected.

## Run the checks

With the local server running, run the following commands in another terminal. The browser checks use Playwright, Chrome or Chromium, and Poppler’s `pdfinfo` and `pdftotext`. Set `CHROME_PATH` to your installed browser or omit it if Playwright’s Chromium is installed. The full unit suite also uses the [OCR dependencies](../README.md#run-the-app).

```sh
npm test
node_modules/.bin/tsc --noEmit
CHROME_PATH=/usr/bin/google-chrome npm run test:demo
npm run build
```

To check the production build locally, run `npm start -- --hostname 127.0.0.1 --port 3109` after the build. In another terminal, run `COACH_TEST_URL=http://127.0.0.1:3109 CHROME_PATH=/usr/bin/google-chrome npm run test:demo`. Set `COACH_CAPTURE_DIR` to keep screenshots and sample PDFs. The tests intercept the learning links and simulate a signed-out account on the regular saved internships page.
