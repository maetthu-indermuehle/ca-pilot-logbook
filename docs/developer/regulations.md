# Regulations: Verified Rules

*Checked 2026-11-29 against the official text. CARs (SOR/96-433) on the Justice Laws website, "current to 2026-11-12, last amended on 2026-06-17". Standard 421 on the Transport Canada website (sections marked "effective 2025/12/17"). Quotes are short; the links have the full wording.*

These are the rules the logbook's formulas and dashboard are built on. If a rule changes, update this file first, then the code. The dashboard rules are coded in `src/Status.js` and tested in `tests/status.test.js`.

**Boundary rule [Decided]:** the CARs say "within the N months preceding the flight", which can be read to include or exclude the same date N months later. The logbook takes the safe reading: something done on 2025-03-10 with a 24-month period is valid **through 2027-03-09**, the day before. The same applies to periods in days (rental currency: a flight on day 1 with 60 days is valid through day 60). Medical periods are the exception: CAR 404.04 (7) makes them end at a month end.

Sources:

- CAR 401.05: <https://laws-lois.justice.gc.ca/eng/regulations/SOR-96-433/section-401.05.html>
- CAR 401.08: <https://laws-lois.justice.gc.ca/eng/regulations/SOR-96-433/section-401.08.html>
- CAR 404.04: <https://laws-lois.justice.gc.ca/eng/regulations/SOR-96-433/section-404.04.html>
- Standard 421: <https://tc.canada.ca/en/corporate-services/acts-regulations/list-regulations/canadian-aviation-regulations-sor-96-433/standards/standard-421-flight-crew-permits-licences-ratings-canadian-aviation-regulations-cars>

## Personal log (CAR 401.08)

Confirmed. The log must contain the holder's name and, for each flight: date, aircraft type and registration, flight crew position, flight conditions (day, night, VFR, IFR), departure and arrival, all intermediate take-offs and landings (aeroplanes), and flight time. Glider launch and balloon inflation methods only apply to those aircraft. Only the holder, or someone the holder authorizes, may make entries. The column mapping in [overview.md](overview.md) covers all of it.

## 5-year recency (CAR 401.05 (1))

A pilot may only use the privileges of a permit, licence or rating if one of these is true:

- **(a)** "the holder has acted as pilot-in-command or co-pilot of an aircraft within the five years preceding the flight", or
- **(a.1)** an approved training program in a Level C or D full-flight simulator within the last 5 years (airline training, not relevant here), or
- **(b)** within the **12 months** before the flight: a **flight review** with a flight instructor of the same aircraft category, the instructor **certifies it in the personal log**, and the holder passed **the appropriate exam** (for a private pilot this is PSTAR).

Standard 421.05 (1) sets the wording of the instructor's certification: "This is to certify that the skill requirement for ___ (permit or licence) has been met", with the date and the instructor's name, signature and licence number.

**Logbook rule:** current until the later of (last PIC or co-pilot flight + 5 years) and (the earlier of flight review date and PSTAR date + 12 months, only if both exist).

## 24-month recurrent training (CAR 401.05 (2)(a))

The holder must have completed a recurrent training program "within the 24 months preceding the flight". Standard 421.05 (2) lists what counts:

- (a) a flight review with a flight instructor of the same category,
- (b) a Transport Canada safety seminar,
- (c) a recurrent training program approved by the Minister,
- (d) the self-paced study program published each year by Transport Canada (the most current one, and the completed copy must be kept),
- (e) a training program or pilot proficiency check required by Parts IV, VI or VII of the CARs,
- (f) the skill requirements for issue or renewal of a permit, licence or rating, for example a night rating, VFR over-the-top rating or the PPL flight test itself,
- (g) the written exam for a permit, licence or rating.

So not every option needs an instructor's signature. The self-paced study program only needs the completed copy kept.

**Logbook rule [Decided, 2026-12-21, #43 finding 2]:** current until the latest **completed** event + 24 months: a Recurrent training row (which records the option (a) to (g) and links to the scan or completed copy), a Flight review (a) or a Flight test (f, the day the test was passed). Passed tests only. What counts is the day something was successfully completed, as CAR 401.05 (2)(a) says ("successfully completed a recurrent training program ... within the 24 months preceding the flight"). The issue date of a licence or rating is not such a day, so Licence and Rating rows never count. A licence row newer than the newest counted entry adds a reminder to record the test or training; it turns the line to **Check data** only when there is no counted entry, or the last one has run out (a pilot who passed the flight test but only recorded the licence). A foreign licence may have had no Canadian flight test, which is why the text asks for "a flight test or written examination".

**An Instrument test or IPC does not count here [Decided, interpretation].** Standard 421.05 (2)(e) names "a training program or Pilot Proficiency Check as required by Parts IV, VI or VII" (quoted from the standard), and CAR 401.05 (3) lists an IPC (c) and a PPC (d) as different things. We found no Transport Canada statement that a standalone IPC is recurrent training, so the logbook does not credit it, on the safe side. A PPC is recorded as Recurrent training, option (e). The other options in the list above are summaries, not word-for-word quotes (the standard's page refuses automated reading); only (e) was checked against the text. An instrument rating flight test is recorded as a Flight test with the type Instrument rating, which counts here as option (f).

## Carrying passengers (CAR 401.05 (2)(b))

Within the **6 months** before the flight, in the **same category and class** of aircraft (or a Level B, C or D full-flight simulator):

- flight wholly by day: "five night or day take-offs and five night or day landings",
- flight wholly or partly by night: "five night take-offs and five night landings".

Night take-offs and landings also count toward the day rule. Night flying itself needs a night rating; this rule only adds the passenger requirement.

**Logbook rule:** take-offs and landings are logged in separate columns [Decided]. Day passengers: at least 5 take-offs (day + night) and at least 5 landings (day + night) in the last 6 months, in aircraft of the same category and class. Night passengers: at least 5 night take-offs and 5 night landings. Each line shows the counts and the date it drops below 5. This needs the aircraft **class** (for example single-engine land) on the `Aircraft` tab.

## Instrument rating recency (CAR 401.05 (3) to (3.2))

Only relevant once an instrument rating is held.

- **(3)** Within the **24 months** before the flight: an instrument rating flight test, an instrument proficiency check, or one of the other listed checks.
- **(3.1)** From the first day of the seventh month after that test or check: **6 instrument approaches to minima within the last 6 months**, in an aircraft (actual or simulated IMC), a Level B, C or D simulator, or a flight training device under supervision.
- **(3.2)** Keep a record of this for 3 years.

There is **no requirement of 6 hours of instrument time**. Our earlier assumption was wrong.

**Logbook rule [Decided, 2026-12-21, #43 finding 2]:** the Rating row only switches the line on. The 24 months and the seventh-month start both run from the day the test or check was passed, never from the rating's issue date (the instrument rating does not expire since SOR/2019-119; CAR 401.48 is reserved). The date comes from an **Instrument test or IPC** row, or from a **Flight test** row whose type is exactly "Instrument rating" (the dropdown value, not any text that contains "instrument"). A rating with neither shows **Check data** and says what to add. Record passed tests only: a failed attempt is not a qualifying event.

**Boundary [Decided]:** the period ends the day before the anniversary, like every other period in the logbook (see the boundary rule at the top). Interpretation Act s. 28 would count the anniversary day itself (a test on 2024-01-01 counts for a flight on 2026-01-01). The logbook stays one day early on purpose: too early is harmless, too late is not.

## Medical certificate (CAR 404.04)

The validity period depends on **the permit or licence whose privileges are used** and on **the age**, not on the medical category. 404.04 does not mention Category 1, 3 or 4. Checked again 2026-11-29.

| Privileges used (aeroplane) | Under 40 | 40 or older | Source |
|---|---|---|---|
| Student pilot permit | 60 months | 60 months | (6), item 12 |
| Private pilot licence | 60 months | 24 months | (6), item 1 |
| Pilot permit, recreational | 60 months | 24 months | (6), item 4 |
| Pilot permit, ultra-light aeroplane | 60 months | 60 months | (6), item 6 |
| Commercial pilot licence, multi-crew pilot licence, or airline transport pilot licence when flying for hire or reward | 12 months | 12 months | (6.1) |
| The same, at 60 or older, or at 40 or older in a single-pilot operation with passengers on board | 6 months | 6 months | (6.2) |

- **Category required (CAR 404.10, checked 2026-11-29):** Category 1 for a commercial, multi-crew or airline transport licence; Category 1 or 3 for a private pilot licence (aeroplane or helicopter); Category 1, 3 or 4 for a student pilot permit (aeroplane) and a recreational permit; Category 1 or 2 for an air traffic controller. What each category's medical standard is (404.04 to 404.06, 404.11) was not read.
- **(6.3):** a CPL or ATPL holder may keep using the privileges of a private pilot licence until the end of the PPL period in (6). So a CPL holder's medical has two ends: one for commercial privileges and a later one for private privileges.
- **Start (404.04 (7)):** the period is counted "from the first day of the month following" the day the medical declaration is signed or the medical exam is done. Example: an exam on 2026-03-14 under age 40 is valid for a PPL until the end of March 2031.
- The text does not say on which date the age is measured. Transport Canada's AIM example uses the age at renewal.
- **Shorter period (404.04 (9)):** the Minister can endorse a shorter period on a physician's recommendation. That date is printed on the certificate.
- **Extension (404.04 (10)):** the Minister can extend a medical by up to 60 days in some cases.

**Logbook rule, current version [Decided]:** the `Certifications` medical row has the exam date. The expiry is calculated for **PPL privileges** (60 months under 40, 24 months at 40 or older, age on the exam date, date of birth from the `Pilot` tab). If the expiry printed on the certificate is typed in, it takes priority.

**Logbook rule, Dashboard [Decided]:** the permits and licences held are read from `Certifications`, and the Dashboard shows one expiry per set of privileges, each from **the medical in effect**, the newest one with a category (see below), checked against the category those privileges accept:

- **Commercial privileges** (CPL, MPL or ATPL row): 12 months, or 6 months at 60 or older. At 40 or older, Details also shows the 6-month date for single-pilot operations with passengers, because the logbook can't tell which kind of operation you fly.
- **Private privileges** (PPL, recreational or pilot permit, and every CPL or ATPL holder under (6.3)): 60 or 24 months. Also used when no permit or licence is recorded, with a note.
- **Student pilot permit**, only while no PPL or higher is held: 60 months at any age.
- The age is taken on the exam date. Without a date of birth the shorter period is used, with a note.
- A **printed expiry** caps every line: no line runs past it. This covers a shorter period endorsed under (9). For a CPL holder whose printed date is the commercial one, the private line comes out too short, which is the safe side.

**The medical in effect [Decided, 2026-12-21, #43 finding 3].** CAR 404.04 (5): a medical certificate is valid from the declaration or examination day "until the earliest of (a) the end of the validity period set out in the table to subsection (6) for the certificate, (b) the end of any shorter validity period endorsed on the certificate by the Minister, and (c) the day on which a new medical certificate is issued to the holder" (Justice Canada's official XML, read 2026-12-19). The text does not limit (c) to the same category, so a newer Category 3 ends an older Category 1 and with it the commercial privileges. So only the **newest** medical (dated on or before today) counts, and each line checks its category against 404.10. If it is not accepted, the line is Not recorded and names the older medical that ended. The logbook has only the exam date; the law switches on the (later) issue date. That ends the older medical a little early, which is the safe side, and a medical issue date column was left out on purpose (a new column, a migration and backup and printout work, for a few days of accuracy in a rare case). The manual says: record a medical once it is issued.

- **Two medicals on the same date:** the lower category counts (Category 3 over Category 1: fewer privileges), with a note to check the data.
- **A medical without a category is ignored**, and the line says which one. The Certifications check column already shows "Medical category missing." for it. With no other medical, the line is Check data.

The `Expiry` column in `Certifications` stays simple: printed expiry, or the private privileges date.

## Night rating, aeroplane (Standard 421.42 (1))

**Experience (421.42 (1)(a)):** at least **20 hours** of pilot flight time in aeroplanes, including:

| Requirement | Minimum | Counted from |
|---|---|---|
| Night flight time | 10 h | Night columns |
| of which dual | 5 h | Night dual |
| of which dual cross-country | 2 h | Cross-country night dual |
| of which solo | 5 h | Night PIC on flights without a name in Co-pilot / Passenger (see below) |
| Solo night take-offs, circuits and landings | 10 | Night take-offs and night landings on those flights, not on a flight that also has dual time at night (the lower of the two counts) |
| Dual instrument time | 10 h | Hood, actual IMC, simulator or FTD |
| of which instrument ground time | at most 5 h | Simulator or FTD |

The instrument time must be "in addition to the 10 hours night flight time". So an hour flown under the hood at night counts toward night time or instrument time, not both.

**Logbook rules, Dashboard [Decided 2026-11-29]:** the logbook can't tell whether hood time was during the night part of a flight, so the overlap (the smaller of the flight's night time and its hood plus IMC time) counts as night time only. Hood and IMC time counts as dual instrument time only on flights with dual time. Simulator or FTD time counts up to 5 hours. The qualifying flight is a `Certifications` row of kind Flight test with the type Night rating. See [dashboard.md](dashboard.md).

**Solo [Decided, 2026-12-21, #43 finding 11, option D].** CAR 400.01: "solo flight time means, with respect to the flight time necessary to acquire a permit, licence or rating, (a) in the case of a pilot, the flight time during which the pilot is the sole flight crew member" (Justice Canada's official XML, read 2026-12-19; Standard 421.42 itself could not be read by a machine, the requirements in the table are from the 2026-11-29 reading). So a passenger who is not crew would not stop a flight from being solo, but the owner's rule is that nobody may be carried at night as PIC before the night rating (from the owner's own training, not from a text we read), so a name in Co-pilot / Passenger on a night PIC flight means flight crew: an instructor or a safety pilot. The logbook therefore:

- counts night PIC time as solo, and says on the line what solo means;
- does **not** count a night PIC flight with a name in Co-pilot / Passenger (`SELF` or empty means alone), and lists those flights with their hours, so the pilot can remove a wrong name;
- counts the PIC hours of a flight with both dual and PIC time at night as solo hours, but not its take-offs and landings (they cannot be told apart), and lists the flight "check by hand".

There is no solo marker in the data. If solo time is needed for more than the night rating (the commercial licence, #10), a solo column would be the real answer.

The standard sets **no time window** for the experience and does **not** say that time flown before or during PPL training is excluded.

**Skill (421.42 (1)(b)):** a qualifying flight with a Transport Canada inspector or an authorized person "within the 12 months preceding the date of application".

**Credit (421.42 (1)(c)):** holders of a night rating in another category need only 5 hours. Not relevant here.

## Aviation language proficiency (Standard 421.06 (4))

Levels: Expert, Operational, Below Operational. The proficiency is annotated on the licence. The standard text read gives **no validity period** for any level.

**Logbook rule:** record only, in the `Certifications` tab (kind Language proficiency, one row per language and per issuing country, with the level). No dashboard status line.

## Not verified

- **Standard 421.26 (PPL medical category):** the part of the page with 421.26 could not be read word for word. The logbook doesn't need it, because the medical category is simply recorded as it appears on the certificate.

## Decisions from this check

1. **Take-offs and landings in separate columns** (day and night), as in ForeFlight. See [column-layout.md](column-layout.md).
2. **Medical expiry** calculated from the exam date, with the certificate's printed expiry taking priority when typed in.
3. **Flight review sign-off page** in the PDF printout, signed by the instructor and scanned. See [column-layout.md](column-layout.md).

4. **Night time before the PPL [Decided]:** it is logged and counts in all totals, but **not** toward the night time for the night rating. Night rating progress only counts night time from flights on or after the PPL issue date (from the `Certifications` tab). Source: the owner's flight examiner. The standard itself does not say this (see below), so it is an interpretation the logbook follows to be on the safe side. Instrument time from PPL training still counts toward the 10 hours of dual instrument time.

Background, from the check:

What CAR 401.19 says (<https://laws-lois.justice.gc.ca/eng/regulations/SOR-96-433/section-401.19.html>): a student permit holder "may act as pilot-in-command" only for training, in Canada, under "day VFR", supervised and without passengers. Students in an integrated course may also act as PIC at night (401.19 (2)). The day VFR limit applies to acting as **PIC**. Nothing in 401.19 or Standard 421.42 forbids **dual** night training with an instructor before the PPL, or excludes that time from the night rating.

So the regulation text only stops pre-PPL **solo** night time, which a normal student can't fly anyway. The stricter rule in decision 4 comes from the examiner.
