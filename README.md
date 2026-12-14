# QA Brief

A release desk for Playwright. It runs a catalog of checks, files a product defect only when an assertion fails, and computes one call: **ship**, **conditional**, **hold**, or **inconclusive**.

A model does not make that call. A later green run does not close the defect.

The included product is Lane desk, a small loopback board used to prove the desk. Five rules are broken while `DEFECTS` is on, and the same checks pass when it is off.

## What it will not do

- It will not generate tests, or edit a check to make a run green.
- It will not turn a missing locator into a product defect.
- It will not close a defect. A person does that, and only after a stable retest.
- It will not treat a smoke subset as a release run.
- It will not change the call because a narration sounded confident.

## Run

Node.js 20 or newer.

```bash
npm install
npx playwright install chromium
npm test
```

The fixture starts with the planted defects on, so the first desk run should hold.

```bash
npm run desk
```

Read `out/brief.html`. The same facts are in `out/brief.md` and `out/cases.csv`. The ledger is `out/ledger.json`.

Healthy build, then the sequence that shows the ledger:

```powershell
# PowerShell. Delete out\ first if you want this exact sequence.
$env:DEFECTS='0'; $env:BUILD='healthy'; npm run desk
$env:DEFECTS='1'; $env:BUILD='defective'; npm run desk
$env:DEFECTS='0'; $env:BUILD='retest'; npm run desk
node src/close.js --ready
$env:DEFECTS='0'; $env:BUILD='confirmed'; npm run desk
```

```bash
DEFECTS=0 BUILD=healthy npm run desk
DEFECTS=1 BUILD=defective npm run desk
DEFECTS=0 BUILD=retest npm run desk
node src/close.js --ready
DEFECTS=0 BUILD=confirmed npm run desk
```

Expected calls, in order: `ship`, `hold`, `conditional`, then `ship` after a person confirms. Delete `out/` to forget the ledger. The desk will not forget it for you.

```bash
npm run desk -- --smoke
```

Smoke is not a release run. Any in-scope check that did not run keeps the call off `ship`. Add `--headed` when you want to watch the browser.

`ci/desk.yml` is that sequence for GitHub Actions. Put the file at `.github/workflows/desk.yml` and it runs on every push: unit checks, healthy `ship`, defective `hold`, a green retest that stays `conditional`, then `ship` after a person confirms.

## The call

| Call | Meaning | Exit |
| --- | --- | --- |
| hold | A critical product defect is open. | 1 |
| inconclusive | No critical product defect is open, but a critical check did not produce a result. It did not run, or it failed as a script, an environment, or something the desk cannot classify. | 2 |
| conditional | The critical checks passed, and something else is unfinished: a lower-severity product defect, a non-critical check with no result, an intermittent pass, or a defect waiting for a person. | 3 |
| ship | Every in-scope check passed, stayed stable, and no defect record is waiting. | 0 |

If the run produces no results file, the exit code is 4.

Checks outside the release are listed on the brief and do not move the call.

## How a failure is classified

| What the error shows | Class | Filed as a product defect |
| --- | --- | --- |
| `expect(` | product | yes |
| `page.goto` or a connection error | environment | no |
| a locator or `getBy*` action that does not resolve | script | no |
| anything else | unclassified | no |

An unclassified or script failure on a critical check still refuses `ship`. The desk would rather call the run inconclusive than accuse the product without an assertion. When a real product failure shows up as a timeout, change the check so the oracle is an assertion, then rerun. The next run rebuilds the record from the catalog and the result.

## Defect records

A product failure opens `D-<case id>`. The same assertion failing again increments the count. A stable pass moves the record to awaiting confirmation.

```bash
node src/close.js D-LD-AUTH-03
node src/close.js --ready
```

`--ready` closes every record that is awaiting confirmation and passed in the latest brief. A flickered pass, a failed retest, or a check that did not run will not close. A closed record opens again if the assertion fails on a later build.

## Optional narration

The release path does not need a model. If you want a short reading of the brief:

```powershell
$env:REVIEW_API_KEY='...'
$env:REVIEW_MODEL='llama-3.3-70b-versatile'
npm run narrate
```

`REVIEW_BASE_URL` defaults to `https://api.groq.com/openai/v1`. Any OpenAI-compatible chat endpoint works. The key stays in the environment.

The reply has to repeat the computed call on its own line, it must not argue for a different call, and every id it cites has to already be in the brief. If that check fails, nothing is written.

## Layout

```
catalog/cases.json    checks, requirement, risk, expected result
e2e/                  Playwright. The title starts with the case id
fixture/              Lane desk, loopback only, with a defect switch
src/                  classification, ledger, call, brief
out/                  generated briefs, ledger, and evidence
```

`npm test` checks the call, the classifier, the fixture rules, the narration guard, and that every automated case id is a test title with the same smoke tag as the catalog.

## Another product

Set `BASE_URL` and the fixture stays down. Replace `catalog/cases.json` and `e2e/`. Keep the case id at the start of each test title.

Run the desk only against a system you are allowed to test. Lane desk listens on `127.0.0.1` only. It is a stand-in for the suite, not an application to deploy.

The fixture account is `lane.lead@desk.local` / `desk-pass-19`.

## Limits

The board is one in-memory list, so the suite runs one worker and resets it before each check. Classification is a heuristic on the error text. The narration is optional, checked, and still only a draft.
